package com.demo.vworld.pohang;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StreamUtils;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Pohang/Yeongilman traffic separation GeoJSON endpoint.
 *
 * <p>The source files stay outside the webapp under the runtime data folder.
 * This controller exposes only the known TSS files used by the scenario layer.
 */
@RestController
@RequestMapping("/api/pohang/tss")
public class PohangTssController {

	private static final List<String> ALLOWED_LAYER_NAMES = Arrays.asList("tseLNE", "tssBND", "tssLPT", "twrTPT");

	private final ResourceLoader resourceLoader;

	@Value("${pohang.tss.data-dir:file:../vworld_rok_data/pohang/}")
	private String dataDir;

	public PohangTssController(ResourceLoader resourceLoader) {
		this.resourceLoader = resourceLoader;
	}

	@GetMapping(value = "/{layerName}.geojson", produces = "application/geo+json;charset=UTF-8")
	public ResponseEntity<String> geojson(@PathVariable String layerName) {
		if (!ALLOWED_LAYER_NAMES.contains(layerName)) {
			return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
		}
		Resource resource = resourceLoader.getResource(normalizedDataDir() + layerName + ".geojson");
		if (!resource.exists()) {
			return ResponseEntity.status(HttpStatus.NOT_FOUND).build();
		}
		try (InputStream in = resource.getInputStream()) {
			String json = StreamUtils.copyToString(in, StandardCharsets.UTF_8);
			return ResponseEntity.ok()
					.contentType(MediaType.valueOf("application/geo+json;charset=UTF-8"))
					.body(json);
		} catch (IOException e) {
			return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
		}
	}

	@GetMapping("/debug")
	public ResponseEntity<Map<String, Object>> debug() {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("dataDir", normalizedDataDir());
		out.put("layers", ALLOWED_LAYER_NAMES);

		Map<String, Boolean> exists = new LinkedHashMap<String, Boolean>();
		for (String layerName : ALLOWED_LAYER_NAMES) {
			Resource resource = resourceLoader.getResource(normalizedDataDir() + layerName + ".geojson");
			exists.put(layerName, resource.exists());
		}
		out.put("exists", exists);
		return ResponseEntity.ok(out);
	}

	private String normalizedDataDir() {
		String dir = dataDir == null ? "" : dataDir.trim();
		if (dir.isEmpty()) {
			dir = "file:../vworld_rok_data/pohang/";
		}
		if (!dir.endsWith("/") && !dir.endsWith("\\")) {
			dir += "/";
		}
		return dir;
	}
}
