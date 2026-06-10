package com.demo.vworld.dynamic;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.index.strtree.STRtree;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.util.StreamUtils;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Manifest에 기록된 청크 bbox만 먼저 읽고, 요청 bbox와 겹치는 청크를 빠르게 찾는다.
 */
public final class SeaMaskChunkCatalog {

	private static final ObjectMapper OM = new ObjectMapper();

	private SeaMaskChunkCatalog() {
	}

	// manifest(JSON)만 읽어 청크 메타(url/west/south/east/north)를 STRtree에 색인. 청크 GeoJSON 본체는 적재하지 않음.
	// maxChunks>0 이면 앞에서부터 N개만 로드(스모크 테스트용). 반환된 ChunkCatalog로 BBOX 질의를 빠르게 처리.
	public static ChunkCatalog load(ResourceLoader resourceLoader, String manifestClasspath, int maxChunks) throws Exception {
		Resource manRes = resourceLoader.getResource(manifestClasspath);
		if (!manRes.exists()) {
			throw new IllegalStateException("manifest not found: " + manifestClasspath);
		}

		String manifestJson;
		try (InputStream in = manRes.getInputStream()) {
			manifestJson = StreamUtils.copyToString(in, StandardCharsets.UTF_8);
		}
		manifestJson = SeaMaskGeoJsonLoader.stripUtf8Bom(manifestJson);

		JsonNode root = OM.readTree(manifestJson);
		JsonNode arr = root.get("chunks");
		if (arr == null || !arr.isArray()) {
			throw new IllegalStateException("manifest chunks array missing");
		}

		String manifestCrs = root.path("crs").asText("EPSG:4326");
		boolean manifestDegrees = manifestCrs.toUpperCase().contains("4326")
				|| manifestCrs.toUpperCase().contains("CRS84");

		int total = arr.size();
		int limit = maxChunks > 0 ? Math.min(maxChunks, total) : total;
		int failed = 0;

		List<ChunkEntry> entries = new ArrayList<ChunkEntry>(limit);
		Envelope manifestEnvelope = new Envelope();
		STRtree index = new STRtree();

		for (int i = 0; i < limit; i++) {
			JsonNode ch = arr.get(i);
			String url = ch.path("url").asText(null);
			if (url == null || url.isEmpty()) {
				failed++;
				continue;
			}

			double west = ch.path("west").asDouble(Double.NaN);
			double south = ch.path("south").asDouble(Double.NaN);
			double east = ch.path("east").asDouble(Double.NaN);
			double north = ch.path("north").asDouble(Double.NaN);
			if (Double.isNaN(west) || Double.isNaN(south) || Double.isNaN(east) || Double.isNaN(north)) {
				failed++;
				continue;
			}

			String resourceLocation = SeaMaskChunkMerger.resolveChunkResourceLocation(url, manRes);
			Resource geoRes = resourceLoader.getResource(resourceLocation);
			if (!geoRes.exists()) {
				failed++;
				continue;
			}

			String id = ch.path("id").asText(String.valueOf(i + 1));
			ChunkEntry entry = new ChunkEntry(id, url, resourceLocation, west, south, east, north);
			entries.add(entry);
			manifestEnvelope.expandToInclude(entry.envelope);
			index.insert(entry.envelope, entry);
		}

		index.build();
		return new ChunkCatalog(manifestClasspath, manifestCrs, manifestDegrees, total, failed, entries, manifestEnvelope, index);
	}

	public static final class ChunkCatalog {
		private final String manifestPath;
		private final String manifestCrs;
		private final boolean manifestDegrees;
		private final int manifestChunkCount;
		private final int loadFailures;
		private final List<ChunkEntry> entries;
		private final Envelope manifestEnvelope;
		private final STRtree index;

		ChunkCatalog(String manifestPath, String manifestCrs, boolean manifestDegrees, int manifestChunkCount,
				int loadFailures, List<ChunkEntry> entries, Envelope manifestEnvelope, STRtree index) {
			this.manifestPath = manifestPath;
			this.manifestCrs = manifestCrs;
			this.manifestDegrees = manifestDegrees;
			this.manifestChunkCount = manifestChunkCount;
			this.loadFailures = loadFailures;
			this.entries = Collections.unmodifiableList(new ArrayList<ChunkEntry>(entries));
			this.manifestEnvelope = new Envelope(manifestEnvelope);
			this.index = index;
		}

		// Original manifest resource location, such as file:/.../hybrid_ocean_manifest.json.
		public String getManifestPath() {
			return manifestPath;
		}

		// manifest의 crs 문자열(예: "EPSG:4326"). 없으면 4326으로 가정.
		public String getManifestCrs() {
			return manifestCrs;
		}

		// 위 crs가 4326/CRS84 계열이면 true. 입력 좌표를 도(deg)로 보고 envelope를 다룸.
		public boolean isManifestDegrees() {
			return manifestDegrees;
		}

		// manifest에 적힌 전체 청크 개수(필터 전).
		public int getManifestChunkCount() {
			return manifestChunkCount;
		}

		// 실제 사용 가능한(파일 존재·BBOX 유효) 청크 수. STRtree 색인된 항목 수와 같음.
		public int getLoadedChunkEntries() {
			return entries.size();
		}

		// manifest에 있었으나 url 누락/BBOX 결손/파일 미존재로 누락된 청크 개수.
		public int getLoadFailures() {
			return loadFailures;
		}

		// 모든 청크 BBOX의 합집합. Cesium "데이터 영역으로 이동"의 카메라 타겟에 사용.
		public Envelope getManifestEnvelope() {
			return new Envelope(manifestEnvelope);
		}

		// 주어진 BBOX와 겹치는 청크 항목들을 STRtree에서 빠르게 조회. 타일 1장당 후보 청크를 좁히는 핵심.
		@SuppressWarnings("unchecked")
		public List<ChunkEntry> query(Envelope envelope) {
			if (envelope == null || envelope.isNull()) {
				return Collections.emptyList();
			}
			List<ChunkEntry> matches = (List<ChunkEntry>) index.query(envelope);
			return matches == null ? Collections.<ChunkEntry>emptyList() : matches;
		}
	}

	public static final class ChunkEntry {
		public final String id;
		public final String url;
		public final String resourceLocation;
		public final double west;
		public final double south;
		public final double east;
		public final double north;
		public final Envelope envelope;

		ChunkEntry(String id, String url, String resourceLocation, double west, double south, double east, double north) {
			this.id = id;
			this.url = url;
			this.resourceLocation = resourceLocation;
			this.west = west;
			this.south = south;
			this.east = east;
			this.north = north;
			this.envelope = new Envelope(west, east, south, north);
		}
	}
}
