package com.demo.vworld.ships;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ships")
public class ShipPositionController {

	private final ShipPositionService shipPositionService;
	private final AisStreamClient aisStreamClient;

	public ShipPositionController(ShipPositionService shipPositionService, AisStreamClient aisStreamClient) {
		this.shipPositionService = shipPositionService;
		this.aisStreamClient = aisStreamClient;
	}

	@GetMapping("/latest")
	public Map<String, Object> latest(
			@RequestParam(required = false) Double west,
			@RequestParam(required = false) Double south,
			@RequestParam(required = false) Double east,
			@RequestParam(required = false) Double north,
			@RequestParam(defaultValue = "5000") int limit) {
		List<ShipPositionDto> ships = shipPositionService.latest(west, south, east, north, limit);
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("count", ships.size());
		out.put("ships", ships);
		return out;
	}

	@GetMapping("/status")
	public Map<String, Object> status() {
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.putAll(shipPositionService.status());
		out.put("aisstreamEnabled", aisStreamClient.isEnabled());
		out.put("aisstreamConnected", aisStreamClient.isConnected());
		out.put("aisstreamLastConnectedAt", aisStreamClient.getLastConnectedAt());
		out.put("aisstreamLastError", aisStreamClient.getLastError());
		out.put("aisstreamBoundingBoxes", aisStreamClient.getBoundingBoxes());
		out.put("aisstreamRawMessages", aisStreamClient.getRawMessages());
		out.put("aisstreamStoredPositionMessages", aisStreamClient.getStoredPositionMessages());
		out.put("aisstreamIgnoredMessages", aisStreamClient.getIgnoredMessages());
		out.put("aisstreamLastMessageType", aisStreamClient.getLastMessageType());
		out.put("aisstreamLastPayloadSnippet", aisStreamClient.getLastPayloadSnippet());
		return out;
	}

	@GetMapping("/{vesselId}/track")
	public Map<String, Object> track(
			@PathVariable String vesselId,
			@RequestParam(defaultValue = "180") int limit) {
		List<ShipTrackPointDto> points = shipPositionService.track(vesselId, limit);
		Map<String, Object> out = new LinkedHashMap<String, Object>();
		out.put("vesselId", vesselId);
		out.put("count", points.size());
		out.put("points", points);
		return out;
	}
}
