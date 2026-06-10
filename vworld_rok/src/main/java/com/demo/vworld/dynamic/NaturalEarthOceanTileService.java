package com.demo.vworld.dynamic;

import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.lang.reflect.Field;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

import javax.annotation.PostConstruct;
import javax.imageio.ImageIO;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;

/**
 * Isolated tile service for the main Natural Earth ocean mask.
 *
 * <p>This reuses the common chunk tile implementation with the main global
 * ocean property namespace, endpoint, and disk cache.
 */
@Service
@Lazy
public class NaturalEarthOceanTileService extends SeaMaskDynamicTileService {

	private static final double KOREA_RADIUS_CENTER_LON = 127.75;
	private static final double KOREA_RADIUS_CENTER_LAT = 36.65;
	private static final double DEFAULT_KOREA_RADIUS_NM = 1000.0;
	private static final double NAUTICAL_MILE_METERS = 1852.0;
	private static final double EARTH_RADIUS_METERS = 6371008.8;

	@Value("${sea.mask.global.source:chunks}")
	private String globalSource;

	@Value("${sea.mask.global.geojson:classpath:static/data/global-ocean/natural_earth_ocean.geojson}")
	private String globalGeojsonLocation;

	@Value("${sea.mask.global.chunks-manifest:file:../vworld_rok_data/global-ocean-hybrid/hybrid_ocean_manifest.json}")
	private String globalChunksManifest;

	@Value("${sea.mask.global.chunks-max:0}")
	private int globalChunksMax;

	@Value("${sea.mask.global.chunk-cache-size:128}")
	private int globalChunkCacheSize;

	@Value("${sea.mask.global.cache-dir:${java.io.tmpdir}/vworld-rok-global-ocean-tiles}")
	private String globalCacheDir;

	@Value("${sea.mask.global.tile-size:256}")
	private int globalTileSize;

	@Value("${sea.mask.global.min-zoom:0}")
	private int globalMinZoom;

	@Value("${sea.mask.global.max-zoom:14}")
	private int globalMaxZoom;

	@Value("${sea.mask.global.fill-color:AA0D2137}")
	private String globalFillColorHex;

	@Value("${sea.mask.global.input-crs:4326}")
	private String globalInputCrs;

	private final Map<String, byte[]> koreaRadiusTileCache = Collections
			.synchronizedMap(new LinkedHashMap<String, byte[]>(512, 0.75f, true) {
				private static final long serialVersionUID = 1L;

				@Override
				protected boolean removeEldestEntry(Map.Entry<String, byte[]> eldest) {
					return size() > 2048;
				}
			});

	public NaturalEarthOceanTileService(ResourceLoader resourceLoader) {
		super(resourceLoader);
	}

	@Override
	@PostConstruct
	public void loadSeaGeometry() {
		setInheritedField("source", globalSource);
		setInheritedField("geojsonLocation", globalGeojsonLocation);
		setInheritedField("chunksManifest", globalChunksManifest);
		setInheritedField("chunksMax", globalChunksMax);
		setInheritedField("chunkCacheSize", globalChunkCacheSize);
		setInheritedField("cacheDir", globalCacheDir);
		setInheritedField("tileSize", globalTileSize);
		setInheritedField("minZoom", globalMinZoom);
		setInheritedField("maxZoom", globalMaxZoom);
		setInheritedField("fillColorHex", globalFillColorHex);
		setInheritedField("inputCrs", globalInputCrs);
		super.loadSeaGeometry();
	}

	public byte[] getKoreaRadiusOceanTilePng(int z, int x, int y, double radiusNm, String colorHex)
			throws IOException {
		double safeRadiusNm = sanitizeRadiusNm(radiusNm);
		String safeColor = normalizeRgbHex(colorHex);
		String cacheKey = z + "/" + x + "/" + y + "|r=" + Math.round(safeRadiusNm * 10.0) + "|c=" + safeColor;
		byte[] cached = koreaRadiusTileCache.get(cacheKey);
		if (cached != null) {
			return cached;
		}

		byte[] basePng = getTilePng(z, x, y);
		BufferedImage base = ImageIO.read(new ByteArrayInputStream(basePng));
		if (base == null) {
			return basePng;
		}

		int width = base.getWidth();
		int height = base.getHeight();
		int rgb = Integer.parseInt(safeColor, 16);
		int colorizedRgb = rgb & 0x00ffffff;
		double radiusMeters = safeRadiusNm * NAUTICAL_MILE_METERS;
		BufferedImage clipped = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
		boolean drew = false;

		for (int py = 0; py < height; py++) {
			for (int px = 0; px < width; px++) {
				int argb = base.getRGB(px, py);
				int alpha = (argb >>> 24) & 0xff;
				if (alpha == 0) {
					continue;
				}
				double[] lonLat = tilePixelCenterLonLat(z, x, y, px, py, width, height);
				double distance = haversineMeters(
						KOREA_RADIUS_CENTER_LON,
						KOREA_RADIUS_CENTER_LAT,
						lonLat[0],
						lonLat[1]);
				if (distance <= radiusMeters) {
					clipped.setRGB(px, py, 0xff000000 | colorizedRgb);
					drew = true;
				}
			}
		}

		byte[] rendered = drew ? encodePng(clipped) : encodePng(new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB));
		koreaRadiusTileCache.put(cacheKey, rendered);
		return rendered;
	}

	public Map<String, Object> koreaRadiusDebugInfo(double radiusNm) {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		double safeRadiusNm = sanitizeRadiusNm(radiusNm);
		out.put("ready", isReady());
		out.put("centerLon", KOREA_RADIUS_CENTER_LON);
		out.put("centerLat", KOREA_RADIUS_CENTER_LAT);
		out.put("radiusNm", safeRadiusNm);
		out.put("radiusMeters", safeRadiusNm * NAUTICAL_MILE_METERS);
		out.put("tileCacheEntries", koreaRadiusTileCache.size());
		return out;
	}

	private void setInheritedField(String name, Object value) {
		try {
			Field field = SeaMaskDynamicTileService.class.getDeclaredField(name);
			field.setAccessible(true);
			field.set(this, value);
		} catch (ReflectiveOperationException e) {
			throw new IllegalStateException("Unable to configure global ocean tile field: " + name, e);
		}
	}

	private static double sanitizeRadiusNm(double radiusNm) {
		if (!Double.isFinite(radiusNm) || radiusNm <= 0.0) {
			return DEFAULT_KOREA_RADIUS_NM;
		}
		return Math.max(1.0, Math.min(radiusNm, 5000.0));
	}

	private static String normalizeRgbHex(String value) {
		if (value == null) {
			return "22e6a8";
		}
		String hex = value.trim();
		if (hex.startsWith("#")) {
			hex = hex.substring(1);
		}
		if (hex.length() == 8) {
			hex = hex.substring(2);
		}
		if (hex.length() != 6 || !hex.matches("[0-9a-fA-F]{6}")) {
			return "22e6a8";
		}
		return hex.toLowerCase();
	}

	private static byte[] encodePng(BufferedImage image) throws IOException {
		ByteArrayOutputStream baos = new ByteArrayOutputStream();
		ImageIO.write(image, "png", baos);
		return baos.toByteArray();
	}

	private static double[] tilePixelCenterLonLat(int z, int x, int y, int px, int py, int width, int height) {
		double n = Math.pow(2.0, z);
		double tileX = x + ((px + 0.5) / width);
		double tileY = y + ((py + 0.5) / height);
		double lon = tileX / n * 360.0 - 180.0;
		double mercatorN = Math.PI * (1.0 - 2.0 * tileY / n);
		double lat = Math.toDegrees(Math.atan(Math.sinh(mercatorN)));
		return new double[] { lon, lat };
	}

	private static double haversineMeters(double lon1, double lat1, double lon2, double lat2) {
		double dLat = Math.toRadians(lat2 - lat1);
		double dLon = Math.toRadians(lon2 - lon1);
		double rLat1 = Math.toRadians(lat1);
		double rLat2 = Math.toRadians(lat2);
		double a = Math.sin(dLat / 2.0) * Math.sin(dLat / 2.0)
				+ Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLon / 2.0) * Math.sin(dLon / 2.0);
		double c = 2.0 * Math.atan2(Math.sqrt(a), Math.sqrt(1.0 - a));
		return EARTH_RADIUS_METERS * c;
	}
}
