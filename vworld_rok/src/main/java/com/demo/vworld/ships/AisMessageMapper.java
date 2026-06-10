package com.demo.vworld.ships;

import java.time.Instant;

import com.fasterxml.jackson.databind.JsonNode;

public final class AisMessageMapper {

	private AisMessageMapper() {
	}

	public static ShipPositionDto fromAisStream(JsonNode root) {
		if (root == null || !"PositionReport".equals(text(root, "MessageType"))) {
			return null;
		}

		JsonNode meta = root.path("MetaData");
		if (meta.isMissingNode()) {
			meta = root.path("Metadata");
		}
		JsonNode report = root.path("Message").path("PositionReport");

		Double lat = firstNumber(report.path("Latitude"), meta.path("latitude"), meta.path("Latitude"));
		Double lon = firstNumber(report.path("Longitude"), meta.path("longitude"), meta.path("Longitude"));
		if (lat == null || lon == null || lat < -90.0 || lat > 90.0 || lon < -180.0 || lon > 180.0) {
			return null;
		}

		Long mmsi = firstLong(meta.path("MMSI"), report.path("UserID"));
		String vesselId = mmsi == null ? null : "mmsi:" + mmsi;
		if (vesselId == null) {
			return null;
		}

		ShipPositionDto out = new ShipPositionDto();
		out.setVesselId(vesselId);
		out.setMmsi(mmsi);
		out.setName(cleanShipName(text(meta, "ShipName")));
		out.setLat(lat);
		out.setLon(lon);
		out.setSog(firstNumber(report.path("Sog"), report.path("SOG")));
		out.setCog(firstNumber(report.path("Cog"), report.path("COG")));
		out.setHeading(normalizeHeading(firstNumber(report.path("TrueHeading"), report.path("Heading"))));
		out.setNavStatus(text(report, "NavigationalStatus"));
		out.setTimestamp(firstText(meta.path("time_utc"), meta.path("Time_UTC"), root.path("time_utc")));
		out.setReceivedAt(Instant.now().toString());
		out.setSource("AISSTREAM");
		return out;
	}

	private static Double normalizeHeading(Double heading) {
		if (heading == null || heading < 0.0 || heading >= 360.0) {
			return null;
		}
		return heading;
	}

	private static String cleanShipName(String name) {
		if (name == null) {
			return null;
		}
		String trimmed = name.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static String text(JsonNode node, String field) {
		return firstText(node == null ? null : node.path(field));
	}

	private static String firstText(JsonNode... nodes) {
		if (nodes == null) {
			return null;
		}
		for (JsonNode node : nodes) {
			if (node == null || node.isMissingNode() || node.isNull()) {
				continue;
			}
			if (node.isTextual()) {
				String value = node.asText();
				return value == null || value.trim().isEmpty() ? null : value.trim();
			}
			if (node.isNumber()) {
				return node.asText();
			}
		}
		return null;
	}

	private static Double firstNumber(JsonNode... nodes) {
		if (nodes == null) {
			return null;
		}
		for (JsonNode node : nodes) {
			if (node == null || node.isMissingNode() || node.isNull()) {
				continue;
			}
			if (node.isNumber()) {
				return node.asDouble();
			}
			if (node.isTextual()) {
				try {
					return Double.valueOf(node.asText());
				} catch (NumberFormatException ex) {
					// Try the next candidate.
				}
			}
		}
		return null;
	}

	private static Long firstLong(JsonNode... nodes) {
		Double value = firstNumber(nodes);
		return value == null ? null : Long.valueOf(value.longValue());
	}
}
