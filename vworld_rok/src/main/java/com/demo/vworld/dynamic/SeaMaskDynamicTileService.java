package com.demo.vworld.dynamic;

import java.awt.AlphaComposite;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.Path2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardOpenOption;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import javax.imageio.ImageIO;

import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryCollection;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.util.StreamUtils;

/**
 * Builds sea-mask PNG tiles from a single GeoJSON or a chunk manifest.
 *
 * single:
 *   Load one GeoJSON into memory once and clip it per tile.
 *
 * chunks:
 *   Load only manifest metadata at startup, then read only the chunk files that
 *   overlap the requested tile. This avoids startup-wide union for large datasets.
 *
 * This class is intentionally not a standalone Spring bean. The main global
 * ocean tile service configures and reuses it as a shared implementation.
 */
public class SeaMaskDynamicTileService {

	private static final Logger log = LoggerFactory.getLogger(SeaMaskDynamicTileService.class);

	private static final double ORIGIN_SHIFT = 20037508.342789244;

	private final GeometryFactory geometryFactory = new GeometryFactory(new PrecisionModel(), 3857);

	private final ResourceLoader resourceLoader;

	private String source = "single";

	private String geojsonLocation = "classpath:static/data/global-ocean/natural_earth_ocean.geojson";

	private String chunksManifest = "";

	private int chunksMax = 0;

	private int chunkCacheSize = 96;

	private String cacheDir = System.getProperty("java.io.tmpdir") + "/vworld-ocean-tiles";

	private int tileSize = 256;

	private int minZoom = 0;

	private int maxZoom = 14;

	private String fillColorHex = "FF0D2137";

	private String inputCrs = "auto";

	private Geometry seaGeometry;
	private PreparedGeometry preparedSea;
	private Envelope loadedEnvelope3857;
	private String resolvedInputCrs;
	private Path cacheBasePath;
	private SeaMaskChunkCatalog.ChunkCatalog chunkCatalog;
	private final Map<String, Geometry> chunkGeometryCache = Collections
			.synchronizedMap(new LinkedHashMap<String, Geometry>(128, 0.75f, true) {
				private static final long serialVersionUID = 1L;

				@Override
				protected boolean removeEldestEntry(Map.Entry<String, Geometry> eldest) {
					return size() > chunkCacheSize;
				}
			});

	// 생성자 주입: classpath/file 리소스 로더를 보관(설정값에 적힌 GeoJSON·manifest를 부팅 시 읽기 위함).
	public SeaMaskDynamicTileService(ResourceLoader resourceLoader) {
		this.resourceLoader = resourceLoader;
	}

	// Load once at startup for the concrete service using this implementation.
	// In chunks mode only the manifest catalog is loaded first; chunk files are read lazily per tile.
	public void loadSeaGeometry() {
		try {
			if (isChunkSource()) {
				loadChunkCatalog();
				return;
			}
			loadSingleGeometry();
		} catch (Exception e) {
			if (isChunkSource()) {
				log.error("Sea mask load failed (chunks): manifest={}, chunks-max={}",
						chunksManifest, chunksMax, e);
			} else {
				log.error("Sea mask load failed (single): geojson={}", geojsonLocation, e);
			}
		}
	}

	private boolean isChunkSource() {
		return "chunks".equalsIgnoreCase(source == null ? "" : source.trim());
	}

	private void loadChunkCatalog() throws Exception {
		chunkGeometryCache.clear();
		seaGeometry = null;
		preparedSea = null;
		chunkCatalog = SeaMaskChunkCatalog.load(resourceLoader, chunksManifest, chunksMax);
		loadedEnvelope3857 = chunkManifestEnvelopeToMercator(chunkCatalog);
		resolvedInputCrs = chunkCatalog.isManifestDegrees() ? "4326->3857(chunks)" : "3857(chunks)";
		cacheBasePath = buildCacheBasePath();

		log.info(
				"Sea mask chunk catalog ready: manifest={}, chunks={}, fail={}, manifest-crs={}, envelope3857=[{}, {}, {}, {}], cacheBase={}",
				chunkCatalog.getManifestPath(),
				chunkCatalog.getLoadedChunkEntries(),
				chunkCatalog.getLoadFailures(),
				chunkCatalog.getManifestCrs(),
				loadedEnvelope3857 == null ? null : loadedEnvelope3857.getMinX(),
				loadedEnvelope3857 == null ? null : loadedEnvelope3857.getMaxX(),
				loadedEnvelope3857 == null ? null : loadedEnvelope3857.getMinY(),
				loadedEnvelope3857 == null ? null : loadedEnvelope3857.getMaxY(),
				cacheBasePath);
	}

	private void loadSingleGeometry() throws Exception {
		chunkCatalog = null;
		chunkGeometryCache.clear();

		Resource res = resourceLoader.getResource(geojsonLocation);
		if (!res.exists()) {
			log.error("Sea mask GeoJSON resource missing: {}", geojsonLocation);
			return;
		}

		try (InputStream in = res.getInputStream()) {
			String json = StreamUtils.copyToString(in, StandardCharsets.UTF_8);
			Geometry g = SeaMaskGeoJsonLoader.load(json, geometryFactory);
			if (g == null || g.isEmpty()) {
				log.warn("No valid geometry found in GeoJSON");
				return;
			}
			g = normalizeToWebMercatorMeters(g);
			if (!g.isValid()) {
				g = g.buffer(0);
			}
			finishLoad(g, geojsonLocation);
		}
	}

	private Envelope chunkManifestEnvelopeToMercator(SeaMaskChunkCatalog.ChunkCatalog catalog) {
		if (catalog == null) {
			return null;
		}
		Envelope manifestEnvelope = catalog.getManifestEnvelope();
		if (manifestEnvelope == null || manifestEnvelope.isNull()) {
			return null;
		}
		if (!catalog.isManifestDegrees()) {
			return manifestEnvelope;
		}
		double[] sw = SeaMaskGeometryProjector.lonLatToWebMercatorMeters(
				manifestEnvelope.getMinX(), manifestEnvelope.getMinY());
		double[] ne = SeaMaskGeometryProjector.lonLatToWebMercatorMeters(
				manifestEnvelope.getMaxX(), manifestEnvelope.getMaxY());
		return new Envelope(sw[0], ne[0], sw[1], ne[1]);
	}

	private void finishLoad(Geometry g, String description) {
		this.seaGeometry = g;
		this.preparedSea = PreparedGeometryFactory.prepare(g);
		this.loadedEnvelope3857 = g.getEnvelopeInternal();
		this.cacheBasePath = buildCacheBasePath();
		log.info(
				"Sea mask loaded: {} (input-crs={}, envelope3857=[{}, {}, {}, {}], cacheBase={})",
				description,
				resolvedInputCrs,
				loadedEnvelope3857.getMinX(), loadedEnvelope3857.getMaxX(),
				loadedEnvelope3857.getMinY(), loadedEnvelope3857.getMaxY(),
				cacheBasePath);
	}

	private Geometry normalizeToWebMercatorMeters(Geometry g) {
		Envelope env = g.getEnvelopeInternal();
		boolean project = false;
		String mode = inputCrs == null ? "auto" : inputCrs.trim().toLowerCase();
		if ("4326".equals(mode)) {
			project = true;
			resolvedInputCrs = "4326->3857(forced)";
		} else if ("3857".equals(mode)) {
			project = false;
			resolvedInputCrs = "3857(forced)";
		} else {
			project = SeaMaskGeometryProjector.looksLikeWgs84Degrees(env);
			if (project) {
				log.info(
						"GeoJSON envelope looks like lon/lat degrees. Applying EPSG:4326 -> EPSG:3857 projection. If the source is already 3857, set the tile service input CRS to 3857.");
				resolvedInputCrs = "4326->3857(auto)";
			} else {
				resolvedInputCrs = "3857(auto)";
			}
		}
		if (!project) {
			return g;
		}
		return SeaMaskGeometryProjector.projectWgs84To3857(g);
	}

	private Path buildCacheBasePath() {
		String key;
		if (isChunkSource()) {
			String chunkSummary = chunkCatalog == null
					? chunksManifest
					: chunkCatalog.getManifestPath() + "|count=" + chunkCatalog.getLoadedChunkEntries()
							+ "|crs=" + chunkCatalog.getManifestCrs();
			key = "chunks|" + chunkSummary + "|max=" + chunksMax + "|"
					+ (resolvedInputCrs == null ? "unknown" : resolvedInputCrs) + "|"
					+ (loadedEnvelope3857 == null ? "none" : loadedEnvelope3857.toString());
		} else {
			key = geojsonLocation + "|" + (resolvedInputCrs == null ? "unknown" : resolvedInputCrs)
					+ "|" + (loadedEnvelope3857 == null ? "none" : loadedEnvelope3857.toString());
		}
		String ns = Integer.toHexString(key.hashCode());
		return Paths.get(cacheDir, ns);
	}

	// Build the debug response for the concrete tile endpoint.
	public Map<String, Object> debugInfo() {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("ready", isReady());
		out.put("source", source);
		out.put("geojsonLocation", geojsonLocation);
		out.put("chunksManifest", chunksManifest);
		out.put("chunksMax", chunksMax);
		out.put("chunkCacheSize", chunkCacheSize);
		if (chunkCatalog != null) {
			Map<String, Object> cm = new LinkedHashMap<String, Object>();
			cm.put("manifestChunkCount", chunkCatalog.getManifestChunkCount());
			cm.put("loadedChunkEntries", chunkCatalog.getLoadedChunkEntries());
			cm.put("loadFailures", chunkCatalog.getLoadFailures());
			cm.put("manifestCrs", chunkCatalog.getManifestCrs());
			cm.put("geometryCacheEntries", chunkGeometryCache.size());
			out.put("chunkCatalog", cm);
		}
		out.put("configuredInputCrs", inputCrs);
		out.put("resolvedInputCrs", resolvedInputCrs);
		out.put("cacheBasePath", cacheBasePath == null ? null : cacheBasePath.toString());
		if (loadedEnvelope3857 != null) {
			Map<String, Double> env = new LinkedHashMap<String, Double>();
			env.put("minX", loadedEnvelope3857.getMinX());
			env.put("maxX", loadedEnvelope3857.getMaxX());
			env.put("minY", loadedEnvelope3857.getMinY());
			env.put("maxY", loadedEnvelope3857.getMaxY());
			out.put("loadedEnvelope3857", env);

			double[] sw = SeaMaskGeometryProjector.webMercatorMetersToLonLat(
					loadedEnvelope3857.getMinX(), loadedEnvelope3857.getMinY());
			double[] ne = SeaMaskGeometryProjector.webMercatorMetersToLonLat(
					loadedEnvelope3857.getMaxX(), loadedEnvelope3857.getMaxY());
			Map<String, Double> ll = new LinkedHashMap<String, Double>();
			ll.put("minLon", sw[0]);
			ll.put("minLat", sw[1]);
			ll.put("maxLon", ne[0]);
			ll.put("maxLat", ne[1]);
			out.put("loadedEnvelopeLonLat", ll);
		}
		return out;
	}

	// 타일 렌더 준비 여부. chunks 모드는 카탈로그 항목>0, single 모드는 단일 geometry 비어있지 않음.
	public boolean isReady() {
		if (isChunkSource()) {
			return chunkCatalog != null && chunkCatalog.getLoadedChunkEntries() > 0;
		}
		return seaGeometry != null && !seaGeometry.isEmpty();
	}

	// 타일 PNG를 만들거나 디스크 캐시에서 반환. 흐름: 디스크캐시 hit→그대로 반환 / miss→renderTile→캐시 저장 후 반환.
	// 줌·x·y 범위 밖이거나 isReady()가 false면 투명 PNG.
	public byte[] getTilePng(int z, int x, int y) throws IOException {
		if (!isReady()) {
			return emptyPng(tileSize);
		}
		if (z < minZoom || z > maxZoom) {
			return emptyPng(tileSize);
		}
		int n = 1 << z;
		if (x < 0 || y < 0 || x >= n || y >= n) {
			return emptyPng(tileSize);
		}

		Path base = cacheBasePath == null ? Paths.get(cacheDir, "default") : cacheBasePath;
		Path cacheFile = base.resolve(String.valueOf(z)).resolve(String.valueOf(x)).resolve(y + ".png");
		if (Files.isRegularFile(cacheFile)) {
			return Files.readAllBytes(cacheFile);
		}

		byte[] rendered = renderTile(z, x, y);
		try {
			Files.createDirectories(cacheFile.getParent());
			Files.write(cacheFile, rendered, StandardOpenOption.CREATE_NEW);
		} catch (FileAlreadyExistsException e) {
			return Files.readAllBytes(cacheFile);
		} catch (IOException e) {
			log.warn("Tile cache write failed, returning response without cache: {}", cacheFile, e);
		}
		return rendered;
	}

	// (lon,lat) 단일 지점이 sea_mask 폴리곤 안에 있는지. chunks 모드는 STRtree로 후보 청크만 골라 검사.
	public boolean containsLonLat(double lon, double lat) {
		if (!isReady() || !isFinite(lon) || !isFinite(lat)) {
			return false;
		}
		double[] xy = SeaMaskGeometryProjector.lonLatToWebMercatorMeters(lon, lat);
		if (loadedEnvelope3857 != null && !loadedEnvelope3857.contains(xy[0], xy[1])) {
			return false;
		}

		Point point = geometryFactory.createPoint(new Coordinate(xy[0], xy[1]));
		if (!isChunkSource()) {
			return preparedSea != null && preparedSea.intersects(point);
		}
		if (chunkCatalog == null) {
			return false;
		}

		Envelope queryEnvelope = chunkCatalog.isManifestDegrees()
				? new Envelope(lon, lon, lat, lat)
				: new Envelope(xy[0], xy[0], xy[1], xy[1]);
		List<SeaMaskChunkCatalog.ChunkEntry> candidates = chunkCatalog.query(queryEnvelope);
		for (SeaMaskChunkCatalog.ChunkEntry entry : candidates) {
			try {
				Geometry chunkGeometry = loadChunkGeometry(entry);
				if (chunkGeometry != null
						&& chunkGeometry.getEnvelopeInternal().contains(xy[0], xy[1])
						&& chunkGeometry.intersects(point)) {
					return true;
				}
			} catch (IOException e) {
				log.warn("Chunk geometry load failed during point check: {} -> {}", entry.url, e.getMessage());
			}
		}
		return false;
	}

	// 항로 폴리라인(2점 이상)을 세그먼트마다 보간 샘플(1~24)로 잘라 모든 샘플이 바다 안인지 확인.
	// 하나라도 바깥이면 inside=false, 실패한 세그먼트/샘플/좌표를 함께 반환.
	public Map<String, Object> checkRoute(List<double[]> lonLatPoints, int samplesPerSegment) {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		if (lonLatPoints == null || lonLatPoints.size() < 2) {
			out.put("inside", false);
			out.put("reason", "route requires at least 2 points");
			return out;
		}

		int samples = Math.max(1, Math.min(samplesPerSegment, 24));
		int checked = 0;
		for (int i = 0; i < lonLatPoints.size() - 1; i++) {
			double[] from = lonLatPoints.get(i);
			double[] to = lonLatPoints.get(i + 1);
			if (from == null || to == null || from.length < 2 || to.length < 2) {
				out.put("inside", false);
				out.put("reason", "invalid route point");
				out.put("failedSegment", i);
				return out;
			}
			for (int s = 0; s <= samples; s++) {
				double t = s / (double) samples;
				double lon = from[0] + (to[0] - from[0]) * t;
				double lat = from[1] + (to[1] - from[1]) * t;
				checked++;
				if (!containsLonLat(lon, lat)) {
					out.put("inside", false);
					out.put("failedSegment", i);
					out.put("failedSample", s);
					out.put("failedLon", lon);
					out.put("failedLat", lat);
					out.put("checkedSamples", checked);
					return out;
				}
			}
		}

		out.put("inside", true);
		out.put("checkedSamples", checked);
		return out;
	}

	private static boolean isFinite(double value) {
		return !Double.isNaN(value) && !Double.isInfinite(value);
	}

	private byte[] renderTile(int z, int x, int y) throws IOException {
		if (isChunkSource()) {
			return renderChunkTile(z, x, y);
		}
		return renderSingleTile(z, x, y);
	}

	private byte[] renderSingleTile(int z, int x, int y) throws IOException {
		if (seaGeometry == null || preparedSea == null) {
			return emptyPng(tileSize);
		}

		double[] b = tileBoundsMercator(z, x, y);
		double xmin = b[0];
		double xmax = b[1];
		double ymin = b[2];
		double ymax = b[3];

		Envelope env = new Envelope(xmin, xmax, ymin, ymax);
		Geometry tileRect = envelopeToPolygon(env);
		if (!preparedSea.intersects(tileRect)) {
			return emptyPng(tileSize);
		}

		Geometry clipped = seaGeometry.intersection(tileRect);
		if (clipped.isEmpty()) {
			return emptyPng(tileSize);
		}
		if (!clipped.isValid()) {
			clipped = clipped.buffer(0);
		}

		Color fill = parseArgb(fillColorHex);
		BufferedImage img = createTransparentImage();
		Graphics2D g2d = createGraphics(img, fill);
		try {
			drawGeometry(g2d, clipped, xmin, ymin, xmax, ymax, tileSize);
		} finally {
			g2d.dispose();
		}

		ByteArrayOutputStream baos = new ByteArrayOutputStream();
		ImageIO.write(img, "png", baos);
		return baos.toByteArray();
	}

	private byte[] renderChunkTile(int z, int x, int y) throws IOException {
		if (chunkCatalog == null) {
			return emptyPng(tileSize);
		}

		double[] b = tileBoundsMercator(z, x, y);
		double xmin = b[0];
		double xmax = b[1];
		double ymin = b[2];
		double ymax = b[3];

		Envelope env3857 = new Envelope(xmin, xmax, ymin, ymax);
		if (loadedEnvelope3857 != null && !loadedEnvelope3857.intersects(env3857)) {
			return emptyPng(tileSize);
		}

		Envelope queryEnvelope = toChunkQueryEnvelope(env3857);
		List<SeaMaskChunkCatalog.ChunkEntry> candidates = chunkCatalog.query(queryEnvelope);
		if (candidates.isEmpty()) {
			return emptyPng(tileSize);
		}

		Geometry tileRect = envelopeToPolygon(env3857);
		Color fill = parseArgb(fillColorHex);
		BufferedImage img = null;
		Graphics2D g2d = null;
		boolean drew = false;

		try {
			for (SeaMaskChunkCatalog.ChunkEntry entry : candidates) {
				Geometry chunkGeometry = loadChunkGeometry(entry);
				if (chunkGeometry == null || chunkGeometry.isEmpty()) {
					continue;
				}
				if (!chunkGeometry.getEnvelopeInternal().intersects(env3857)) {
					continue;
				}

				Geometry clipped = chunkGeometry.intersection(tileRect);
				if (clipped.isEmpty()) {
					continue;
				}
				if (!clipped.isValid()) {
					clipped = clipped.buffer(0);
				}

				if (!drew) {
					img = createTransparentImage();
					g2d = createGraphics(img, fill);
					drew = true;
				}
				drawGeometry(g2d, clipped, xmin, ymin, xmax, ymax, tileSize);
			}
		} finally {
			if (g2d != null) {
				g2d.dispose();
			}
		}

		if (!drew || img == null) {
			return emptyPng(tileSize);
		}

		ByteArrayOutputStream baos = new ByteArrayOutputStream();
		ImageIO.write(img, "png", baos);
		return baos.toByteArray();
	}

	private Envelope toChunkQueryEnvelope(Envelope tileEnvelope3857) {
		if (chunkCatalog == null || !chunkCatalog.isManifestDegrees()) {
			return tileEnvelope3857;
		}
		double[] sw = SeaMaskGeometryProjector.webMercatorMetersToLonLat(
				tileEnvelope3857.getMinX(), tileEnvelope3857.getMinY());
		double[] ne = SeaMaskGeometryProjector.webMercatorMetersToLonLat(
				tileEnvelope3857.getMaxX(), tileEnvelope3857.getMaxY());
		return new Envelope(sw[0], ne[0], sw[1], ne[1]);
	}

	private Geometry loadChunkGeometry(SeaMaskChunkCatalog.ChunkEntry entry) throws IOException {
		Geometry cached = chunkGeometryCache.get(entry.resourceLocation);
		if (cached != null) {
			return cached;
		}

		Resource res = resourceLoader.getResource(entry.resourceLocation);
		if (!res.exists()) {
			log.warn("Chunk file missing while rendering tile: {}", entry.resourceLocation);
			return null;
		}

		try (InputStream in = res.getInputStream()) {
			String json = StreamUtils.copyToString(in, StandardCharsets.UTF_8);
			Geometry g = SeaMaskGeoJsonLoader.load(json, geometryFactory);
			if (g == null || g.isEmpty()) {
				return null;
			}
			g = normalizeToWebMercatorMeters(g);
			if (!g.isValid()) {
				g = g.buffer(0);
			}
			chunkGeometryCache.put(entry.resourceLocation, g);
			return g;
		} catch (Exception e) {
			log.warn("Chunk geometry load failed during tile render: {} -> {}", entry.resourceLocation, e.getMessage());
			return null;
		}
	}

	private BufferedImage createTransparentImage() {
		return new BufferedImage(tileSize, tileSize, BufferedImage.TYPE_INT_ARGB);
	}

	private Graphics2D createGraphics(BufferedImage img, Color fill) {
		Graphics2D g2d = img.createGraphics();
		g2d.setComposite(AlphaComposite.Src);
		g2d.setColor(new Color(0, 0, 0, 0));
		g2d.fillRect(0, 0, tileSize, tileSize);
		g2d.setComposite(AlphaComposite.SrcOver);
		g2d.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_OFF);
		g2d.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
		g2d.setColor(fill);
		return g2d;
	}

	private void drawGeometry(Graphics2D g2d, Geometry geom, double xmin, double ymin, double xmax, double ymax,
			int size) {
		if (geom == null || geom.isEmpty()) {
			return;
		}
		if (geom instanceof GeometryCollection && !(geom instanceof Polygon) && !(geom instanceof MultiPolygon)) {
			for (int i = 0; i < geom.getNumGeometries(); i++) {
				drawGeometry(g2d, geom.getGeometryN(i), xmin, ymin, xmax, ymax, size);
			}
			return;
		}
		if (geom instanceof Polygon) {
			fillPolygon(g2d, (Polygon) geom, xmin, ymin, xmax, ymax, size);
		} else if (geom instanceof MultiPolygon) {
			MultiPolygon mp = (MultiPolygon) geom;
			for (int i = 0; i < mp.getNumGeometries(); i++) {
				fillPolygon(g2d, (Polygon) mp.getGeometryN(i), xmin, ymin, xmax, ymax, size);
			}
		}
	}

	private void fillPolygon(Graphics2D g2d, Polygon poly, double xmin, double ymin, double xmax, double ymax,
			int size) {
		Path2D.Double path = new Path2D.Double(Path2D.WIND_EVEN_ODD);
		appendRing(path, poly.getExteriorRing(), xmin, ymin, xmax, ymax, size);
		for (int i = 0; i < poly.getNumInteriorRing(); i++) {
			appendRing(path, poly.getInteriorRingN(i), xmin, ymin, xmax, ymax, size);
		}
		g2d.fill(path);
	}

	private void appendRing(Path2D.Double path, LineString ring, double xmin, double ymin, double xmax, double ymax,
			int size) {
		Coordinate[] cs = ring.getCoordinates();
		if (cs.length == 0) {
			return;
		}
		double px0 = worldToPixelX(cs[0].x, xmin, xmax, size);
		double py0 = worldToPixelY(cs[0].y, ymin, ymax, size);
		path.moveTo(px0, py0);
		for (int i = 1; i < cs.length; i++) {
			path.lineTo(worldToPixelX(cs[i].x, xmin, xmax, size), worldToPixelY(cs[i].y, ymin, ymax, size));
		}
		path.closePath();
	}

	private static double worldToPixelX(double mx, double xmin, double xmax, int size) {
		return (mx - xmin) / (xmax - xmin) * size;
	}

	private static double worldToPixelY(double my, double ymin, double ymax, int size) {
		return size - (my - ymin) / (ymax - ymin) * size;
	}

	private static Color parseArgb(String hex) {
		if (hex == null || hex.length() != 8) {
			return new Color(13, 33, 55, 255);
		}
		try {
			long v = Long.parseLong(hex, 16);
			int a = (int) ((v >> 24) & 0xff);
			int r = (int) ((v >> 16) & 0xff);
			int g = (int) ((v >> 8) & 0xff);
			int b = (int) (v & 0xff);
			return new Color(r, g, b, a);
		} catch (NumberFormatException e) {
			return new Color(13, 33, 55, 255);
		}
	}

	private static byte[] emptyPng(int size) throws IOException {
		BufferedImage img = new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
		ByteArrayOutputStream baos = new ByteArrayOutputStream();
		ImageIO.write(img, "png", baos);
		return baos.toByteArray();
	}

	private Polygon envelopeToPolygon(Envelope env) {
		Coordinate[] cs = new Coordinate[] {
				new Coordinate(env.getMinX(), env.getMinY()),
				new Coordinate(env.getMaxX(), env.getMinY()),
				new Coordinate(env.getMaxX(), env.getMaxY()),
				new Coordinate(env.getMinX(), env.getMaxY()),
				new Coordinate(env.getMinX(), env.getMinY())
		};
		return geometryFactory.createPolygon(geometryFactory.createLinearRing(cs));
	}

	static double[] tileBoundsMercator(int z, int x, int y) {
		double res = (2.0 * ORIGIN_SHIFT) / (1 << z);
		double xmin = -ORIGIN_SHIFT + x * res;
		double xmax = -ORIGIN_SHIFT + (x + 1) * res;
		double ymax = ORIGIN_SHIFT - y * res;
		double ymin = ORIGIN_SHIFT - (y + 1) * res;
		return new double[] { xmin, xmax, ymin, ymax };
	}
}
