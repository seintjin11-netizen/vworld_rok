package com.demo.vworld.dynamic;

import java.util.ArrayList;
import java.util.List;

import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LinearRing;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.operation.union.UnaryUnionOp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * EPSG:3857 좌표 GeoJSON(Feature / FeatureCollection / Polygon / MultiPolygon) 로드.
 */
public final class SeaMaskGeoJsonLoader {

	private static final ObjectMapper MAPPER = new ObjectMapper();
	private static final char UTF8_BOM = '\uFEFF';

	private SeaMaskGeoJsonLoader() {
	}

	// GeoJSON 문자열(Feature/FeatureCollection/Polygon/MultiPolygon/GeometryCollection)을 JTS Geometry로 변환.
	// FeatureCollection이면 모든 feature의 geometry를 UnaryUnion으로 합쳐서 단일 Geometry로 돌려줌.
	public static Geometry load(String json, GeometryFactory gf) throws Exception {
		json = stripUtf8Bom(json);
		JsonNode root = MAPPER.readTree(json);
		String type = root.path("type").asText("");
		if ("FeatureCollection".equals(type)) {
			List<Geometry> parts = new ArrayList<>();
			JsonNode feats = root.get("features");
			if (feats != null && feats.isArray()) {
				for (JsonNode f : feats) {
					Geometry g = parseGeometry(f.get("geometry"), gf);
					if (g != null && !g.isEmpty()) {
						parts.add(g);
					}
				}
			}
			if (parts.isEmpty()) {
				return gf.createEmpty(2);
			}
			return UnaryUnionOp.union(parts);
		}
		if ("Feature".equals(type)) {
			return parseGeometry(root.get("geometry"), gf);
		}
		return parseGeometry(root, gf);
	}

	private static Geometry parseGeometry(JsonNode g, GeometryFactory gf) throws Exception {
		if (g == null || g.isNull()) {
			return null;
		}
		String t = g.path("type").asText("");
		if ("Polygon".equals(t)) {
			return parsePolygon(g.get("coordinates"), gf);
		}
		if ("MultiPolygon".equals(t)) {
			JsonNode polys = g.get("coordinates");
			List<Polygon> list = new ArrayList<>();
			for (int i = 0; i < polys.size(); i++) {
				Polygon p = parsePolygon(polys.get(i), gf);
				if (p != null && !p.isEmpty()) {
					list.add(p);
				}
			}
			if (list.isEmpty()) {
				return gf.createEmpty(2);
			}
			return gf.createMultiPolygon(list.toArray(new Polygon[0]));
		}
		if ("GeometryCollection".equals(t)) {
			JsonNode geoms = g.get("geometries");
			if (geoms == null || !geoms.isArray()) {
				return gf.createEmpty(2);
			}
			List<Geometry> list = new ArrayList<>();
			for (JsonNode child : geoms) {
				Geometry cg = parseGeometry(child, gf);
				if (cg != null && !cg.isEmpty()) {
					list.add(cg);
				}
			}
			if (list.isEmpty()) {
				return gf.createEmpty(2);
			}
			return gf.createGeometryCollection(list.toArray(new Geometry[0]));
		}
		return null;
	}

	static String stripUtf8Bom(String text) {
		if (text == null || text.isEmpty()) {
			return text;
		}
		return text.charAt(0) == UTF8_BOM ? text.substring(1) : text;
	}

	private static Polygon parsePolygon(JsonNode rings, GeometryFactory gf) {
		if (rings == null || rings.size() == 0) {
			return null;
		}
		LinearRing shell = linearRing(rings.get(0), gf);
		if (shell == null) {
			return null;
		}
		List<LinearRing> holeList = new ArrayList<>();
		for (int i = 1; i < rings.size(); i++) {
			LinearRing h = linearRing(rings.get(i), gf);
			if (h != null) {
				holeList.add(h);
			}
		}
		return gf.createPolygon(shell, holeList.toArray(new LinearRing[0]));
	}

	private static LinearRing linearRing(JsonNode pts, GeometryFactory gf) {
		int n = pts.size();
		if (n < 3) {
			return null;
		}
		Coordinate[] cs = new Coordinate[n];
		for (int i = 0; i < n; i++) {
			cs[i] = coordFromJsonArray(pts.get(i));
		}
		return gf.createLinearRing(cs);
	}

	/**
	 * JTS {@code new Coordinate(x,y)} 는 z를 NaN으로 두어 overlay/union 시 TopologyException이 날 수 있음.
	 * GeoJSON은 보통 [lon,lat] 또는 [lon,lat,ele] 이므로 z는 0 또는 유효한 값만 사용.
	 */
	static Coordinate coordFromJsonArray(JsonNode p) {
		double x = p.get(0).asDouble();
		double y = p.get(1).asDouble();
		double z = 0;
		if (p.size() > 2) {
			double t = p.get(2).asDouble();
			if (!Double.isNaN(t) && !Double.isInfinite(t)) {
				z = t;
			}
		}
		return new Coordinate(x, y, z);
	}
}
