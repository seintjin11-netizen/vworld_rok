package com.demo.vworld.dynamic;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.TopologyException;
import org.locationtech.jts.operation.union.UnaryUnionOp;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.util.StreamUtils;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Loads every chunk GeoJSON referenced by a manifest and merges them into one
 * {@link Geometry}.
 */
public final class SeaMaskChunkMerger {

	private static final Logger log = LoggerFactory.getLogger(SeaMaskChunkMerger.class);

	private static final ObjectMapper OM = new ObjectMapper();

	private SeaMaskChunkMerger() {
	}

	/**
	 * @param manifestClasspath
	 *            manifest resource location, for example file:/.../hybrid_ocean_manifest.json
	 * @param maxChunks
	 *            0이면 전부, 양수면 앞에서부터 N개만 (부하 테스트용)
	 */
	// manifest의 모든 청크 GeoJSON을 메모리로 로드해 하나의 Geometry로 병합(union). 단일 거대한 마스크가 필요한
	// 경우용(현재 index4 동적 타일은 청크 카탈로그를 쓰므로 직접 호출하지 않지만, 다른 PoC에서 활용 가능한 보조 API).
	public static MergeResult mergeFromManifest(ResourceLoader resourceLoader, GeometryFactory geometryFactory,
			String manifestClasspath, int maxChunks) throws Exception {
		Resource manRes = resourceLoader.getResource(manifestClasspath);
		if (!manRes.exists()) {
			throw new IllegalStateException("manifest 없음: " + manifestClasspath);
		}
		String manifestJson;
		try (InputStream in = manRes.getInputStream()) {
			manifestJson = StreamUtils.copyToString(in, StandardCharsets.UTF_8);
		}
		JsonNode root = OM.readTree(manifestJson);
		JsonNode arr = root.get("chunks");
		if (arr == null || !arr.isArray()) {
			throw new IllegalStateException("manifest에 chunks 배열 없음");
		}

		List<Geometry> parts = new ArrayList<>();
		int total = arr.size();
		int limit = maxChunks > 0 ? Math.min(maxChunks, total) : total;
		int failed = 0;

		for (int i = 0; i < limit; i++) {
			JsonNode ch = arr.get(i);
			String url = ch.path("url").asText(null);
			if (url == null || url.isEmpty()) {
				failed++;
				continue;
			}
			String classpath = resolveChunkResourceLocation(url, manRes);
			Resource geoRes = resourceLoader.getResource(classpath);
			if (!geoRes.exists()) {
				log.warn("청크 파일 없음: {} (manifest index {})", classpath, i);
				failed++;
				continue;
			}
			try (InputStream gin = geoRes.getInputStream()) {
				String gj = StreamUtils.copyToString(gin, StandardCharsets.UTF_8);
				Geometry g = SeaMaskGeoJsonLoader.load(gj, geometryFactory);
				if (g != null && !g.isEmpty()) {
					parts.add(g);
				}
			} catch (Exception ex) {
				log.warn("청크 로드 실패: {} — {}", classpath, ex.getMessage());
				failed++;
			}
			if ((i + 1) % 50 == 0 || i + 1 == limit) {
				log.info("청크 병합 진행: {}/{} (실패 누적 {})", i + 1, limit, failed);
			}
		}

		if (parts.isEmpty()) {
			throw new IllegalStateException("병합할 청크 지오메트리가 없습니다. 실패=" + failed);
		}

		log.info("청크 병합(union) 시작 — 지오메트리 {}개", parts.size());
		Geometry merged = unionAllWithFallback(parts);
		log.info("청크 병합 완료 — isEmpty={}, valid={}", merged.isEmpty(), merged.isValid());

		return new MergeResult(merged, manifestClasspath, total, limit, failed, parts.size());
	}

	/**
	 * 인접 청크 경계·미세 자기교차 등으로 {@link UnaryUnionOp} 단독 호출이 TopologyException 나는 경우가 있어
	 * 정리(buffer 0) → 재시도 → 캐스케이드 안전 병합 → EPSG:3857에서 재시도 순으로 폴백합니다.
	 */
	static Geometry unionAllWithFallback(List<Geometry> parts) {
		List<Geometry> cleaned = new ArrayList<>(parts.size());
		for (Geometry g : parts) {
			cleaned.add(cleanPolygonalChunk(g));
		}
		try {
			return UnaryUnionOp.union(cleaned);
		} catch (TopologyException e) {
			log.warn("UnaryUnion 실패(EPSG:4326), 캐스케이드 병합 시도: {}", e.getMessage());
			try {
				return cascadedSafeUnion(cleaned, false);
			} catch (TopologyException e2) {
				log.warn("캐스케이드 병합 실패(4326), EPSG:3857 투영 후 재시도: {}", e2.getMessage());
				List<Geometry> m = new ArrayList<>(cleaned.size());
				for (Geometry g : cleaned) {
					m.add(SeaMaskGeometryProjector.projectWgs84To3857(g));
				}
				try {
					return UnaryUnionOp.union(m);
				} catch (TopologyException e3) {
					log.warn("UnaryUnion 실패(3857), 캐스케이드 병합(미터): {}", e3.getMessage());
					return cascadedSafeUnion(m, true);
				}
			}
		}
	}

	private static Geometry cleanPolygonalChunk(Geometry g) {
		if (g == null || g.isEmpty()) {
			return g;
		}
		try {
			if (!g.isValid()) {
				return g.buffer(0);
			}
		} catch (Exception ex) {
			log.debug("청크 buffer(0) 정리 시도 중 예외(무시 후 원본): {}", ex.getMessage());
		}
		return g;
	}

	/** 이진 트리로 줄여가며 병합(레벨마다 safeBinaryUnion). */
	private static Geometry cascadedSafeUnion(List<Geometry> geoms, boolean mercatorMeters) {
		List<Geometry> cur = new ArrayList<>(geoms);
		while (cur.size() > 1) {
			List<Geometry> next = new ArrayList<>((cur.size() + 1) / 2);
			for (int i = 0; i < cur.size(); i += 2) {
				if (i + 1 < cur.size()) {
					next.add(safeBinaryUnion(cur.get(i), cur.get(i + 1), mercatorMeters));
				} else {
					next.add(cur.get(i));
				}
			}
			cur = next;
		}
		return cur.get(0);
	}

	private static Geometry safeBinaryUnion(Geometry a, Geometry b, boolean mercatorMeters) {
		double epsDeg = 1e-9;
		double epsM = 1e-4;
		double eps = mercatorMeters ? epsM : epsDeg;
		if (a == null || a.isEmpty()) {
			return b;
		}
		if (b == null || b.isEmpty()) {
			return a;
		}
		try {
			return a.union(b);
		} catch (TopologyException e) {
			try {
				return a.buffer(0).union(b.buffer(0));
			} catch (TopologyException e2) {
				try {
					return a.buffer(eps).union(b.buffer(eps));
				} catch (TopologyException e3) {
					return a.buffer(eps * 10).union(b.buffer(eps * 10));
				}
			}
		}
	}

	/**
	 * Convert a web-style chunk URL into a Spring static resource path.
	 */
	static String toClasspathStatic(String webPath) {
		if (webPath.startsWith("classpath:") || webPath.startsWith("file:")) {
			return webPath;
		}
		if (webPath.startsWith("/")) {
			return "classpath:static" + webPath;
		}
		return "classpath:static/" + webPath;
	}

	static String resolveChunkResourceLocation(String chunkUrl, Resource manifestResource) {
		if (chunkUrl == null) {
			return null;
		}
		String trimmed = chunkUrl.trim();
		if (trimmed.startsWith("classpath:") || trimmed.startsWith("file:")) {
			return trimmed;
		}
		if (trimmed.startsWith("/")) {
			return toClasspathStatic(trimmed);
		}
		if (manifestResource != null) {
			try {
				if (manifestResource.isFile()) {
					File parent = manifestResource.getFile().getParentFile();
					if (parent != null) {
						Path resolved = parent.toPath()
								.resolve(trimmed.replace('\\', File.separatorChar).replace('/', File.separatorChar))
								.normalize();
						return resolved.toUri().toString();
					}
				}
			} catch (IOException ignored) {
				// Fall back to the legacy static classpath behavior below.
			}
		}
		return toClasspathStatic(trimmed);
	}

	public static final class MergeResult {
		public final Geometry geometry;
		public final String manifestPath;
		public final int manifestChunkCount;
		public final int loadedChunkEntries;
		public final int loadFailures;
		public final int geometryParts;

		MergeResult(Geometry geometry, String manifestPath, int manifestChunkCount, int loadedChunkEntries,
				int loadFailures, int geometryParts) {
			this.geometry = geometry;
			this.manifestPath = manifestPath;
			this.manifestChunkCount = manifestChunkCount;
			this.loadedChunkEntries = loadedChunkEntries;
			this.loadFailures = loadFailures;
			this.geometryParts = geometryParts;
		}
	}
}
