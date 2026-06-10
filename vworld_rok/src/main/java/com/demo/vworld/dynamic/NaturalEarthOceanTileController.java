package com.demo.vworld.dynamic;

import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Natural Earth global ocean XYZ mask for the main index page.
 */
@RestController
@RequestMapping("/api/global-ocean-tiles/sea_mask")
public class NaturalEarthOceanTileController {

	private final NaturalEarthOceanTileService naturalEarthOceanTileService;

	public NaturalEarthOceanTileController(NaturalEarthOceanTileService naturalEarthOceanTileService) {
		this.naturalEarthOceanTileService = naturalEarthOceanTileService;
	}

	@GetMapping(value = "/{z}/{x}/{y}.png", produces = MediaType.IMAGE_PNG_VALUE)
	public ResponseEntity<byte[]> tile(@PathVariable int z, @PathVariable int x, @PathVariable int y) {
		try {
			byte[] png = naturalEarthOceanTileService.getTilePng(z, x, y);
			return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(png);
		} catch (IOException e) {
			return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
		}
	}

	@GetMapping("/debug")
	public ResponseEntity<Map<String, Object>> debug() {
		return ResponseEntity.ok(naturalEarthOceanTileService.debugInfo());
	}

	@GetMapping(value = "/korea-radius/{z}/{x}/{y}.png", produces = MediaType.IMAGE_PNG_VALUE)
	public ResponseEntity<byte[]> koreaRadiusTile(@PathVariable int z, @PathVariable int x, @PathVariable int y,
			@RequestParam(defaultValue = "1000") double radiusNm,
			@RequestParam(defaultValue = "22e6a8") String color) {
		try {
			byte[] png = naturalEarthOceanTileService.getKoreaRadiusOceanTilePng(z, x, y, radiusNm, color);
			return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).body(png);
		} catch (IOException e) {
			return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
		}
	}

	@GetMapping("/korea-radius/debug")
	public ResponseEntity<Map<String, Object>> koreaRadiusDebug(
			@RequestParam(defaultValue = "1000") double radiusNm) {
		return ResponseEntity.ok(naturalEarthOceanTileService.koreaRadiusDebugInfo(radiusNm));
	}

	@GetMapping("/contains")
	public ResponseEntity<Map<String, Object>> contains(@RequestParam double lon, @RequestParam double lat) {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("lon", lon);
		out.put("lat", lat);
		out.put("inside", naturalEarthOceanTileService.containsLonLat(lon, lat));
		return ResponseEntity.ok(out);
	}

	@PostMapping(value = "/route-check", consumes = MediaType.APPLICATION_JSON_VALUE,
			produces = MediaType.APPLICATION_JSON_VALUE)
	public ResponseEntity<Map<String, Object>> routeCheck(@RequestBody Map<String, Object> body) {
		int samplesPerSegment = intValue(body.get("samplesPerSegment"), 8);
		List<double[]> points = parsePoints(body.get("points"));
		return ResponseEntity.ok(naturalEarthOceanTileService.checkRoute(points, samplesPerSegment));
	}

	@SuppressWarnings("unchecked")
	private static List<double[]> parsePoints(Object rawPoints) {
		List<double[]> points = new ArrayList<double[]>();
		if (!(rawPoints instanceof List)) {
			return points;
		}
		for (Object item : (List<Object>) rawPoints) {
			if (item instanceof Map) {
				Map<String, Object> m = (Map<String, Object>) item;
				double lon = doubleValue(m.get("lon"), Double.NaN);
				double lat = doubleValue(m.get("lat"), Double.NaN);
				if (Double.isFinite(lon) && Double.isFinite(lat)) {
					points.add(new double[] { lon, lat });
				}
			} else if (item instanceof List) {
				List<Object> arr = (List<Object>) item;
				if (arr.size() >= 2) {
					double lon = doubleValue(arr.get(0), Double.NaN);
					double lat = doubleValue(arr.get(1), Double.NaN);
					if (Double.isFinite(lon) && Double.isFinite(lat)) {
						points.add(new double[] { lon, lat });
					}
				}
			}
		}
		return points;
	}

	private static double doubleValue(Object value, double fallback) {
		if (value instanceof Number) {
			return ((Number) value).doubleValue();
		}
		if (value instanceof String) {
			try {
				return Double.parseDouble((String) value);
			} catch (NumberFormatException ignore) {
				return fallback;
			}
		}
		return fallback;
	}

	private static int intValue(Object value, int fallback) {
		if (value instanceof Number) {
			return ((Number) value).intValue();
		}
		if (value instanceof String) {
			try {
				return Integer.parseInt((String) value);
			} catch (NumberFormatException ignore) {
				return fallback;
			}
		}
		return fallback;
	}
}
