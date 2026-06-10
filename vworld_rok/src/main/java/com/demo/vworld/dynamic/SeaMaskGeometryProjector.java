package com.demo.vworld.dynamic;

import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.CoordinateSequence;
import org.locationtech.jts.geom.CoordinateSequenceFilter;

/**
 * 동적 타일 렌더는 타일 경계가 Web Mercator(m)인데, GeoJSON이 EPSG:4326(도)이면
 * 같은 숫자공간으로 intersection/픽셀 변환을 하면 결과가 완전히 틀어짐 → 반드시 3857로 맞춤.
 */
public final class SeaMaskGeometryProjector {

	private SeaMaskGeometryProjector() {
	}

	private static final double R = 6378137.0;
	private static final double MAX_M = 20037508.342789244;

	/**
	 * envelope가 전형적인 경위도 범위면 true (EPSG:4326으로 간주).
	 */
	// envelope 범위(lon[-180,180], lat[-90,90])만 보고 4326으로 추정. input-crs=auto일 때 자동 판정에 사용.
	public static boolean looksLikeWgs84Degrees(Envelope env) {
		if (env == null) {
			return false;
		}
		return env.getMinX() >= -180.0 && env.getMaxX() <= 180.0
				&& env.getMinY() >= -90.0 && env.getMaxY() <= 90.0
				&& env.getMaxX() - env.getMinX() < 360.0
				&& env.getMaxY() - env.getMinY() < 180.0;
	}

	/**
	 * WGS84 경위도(도) → EPSG:3857 구면 Web Mercator (미터). 복사본에 적용.
	 */
	// 경위도(도) Geometry → Web Mercator(미터) Geometry로 좌표 변환(복사본). 타일 픽셀 변환과 단위를 맞추기 위함.
	public static Geometry projectWgs84To3857(Geometry g) {
		Geometry copy = g.copy();
		copy.apply(new CoordinateSequenceFilter() {
			@Override
			public void filter(CoordinateSequence seq, int i) {
				double lon = seq.getX(i);
				double lat = seq.getY(i);
				double[] xy = lonLatToWebMercatorMeters(lon, lat);
				seq.setOrdinate(i, 0, xy[0]);
				seq.setOrdinate(i, 1, xy[1]);
			}

			@Override
			public boolean isDone() {
				return false;
			}

			@Override
			public boolean isGeometryChanged() {
				return true;
			}
		});
		copy.geometryChanged();
		copy.setSRID(3857);
		return copy;
	}

	/**
	 * EPSG:3857(Web Mercator meters) → WGS84 경위도(도). 복사본에 적용.
	 */
	// Web Mercator(미터) Geometry → 경위도(도) Geometry로 역변환(복사본). water 응답·debug용 BBOX 표기에 사용.
	public static Geometry project3857ToWgs84(Geometry g) {
		Geometry copy = g.copy();
		copy.apply(new CoordinateSequenceFilter() {
			@Override
			public void filter(CoordinateSequence seq, int i) {
				double x = seq.getX(i);
				double y = seq.getY(i);
				double[] lonLat = webMercatorMetersToLonLat(x, y);
				seq.setOrdinate(i, 0, lonLat[0]);
				seq.setOrdinate(i, 1, lonLat[1]);
			}

			@Override
			public boolean isDone() {
				return false;
			}

			@Override
			public boolean isGeometryChanged() {
				return true;
			}
		});
		copy.geometryChanged();
		copy.setSRID(4326);
		return copy;
	}

	// Web Mercator(m) → 경위도(°) 단일 좌표 변환 유틸.
	public static double[] webMercatorMetersToLonLat(double x, double y) {
		double lon = (x / MAX_M) * 180.0;
		double lat = Math.toDegrees(2.0 * Math.atan(Math.exp(y / R)) - Math.PI / 2.0);
		return new double[] { lon, lat };
	}

	/**
	 * Spherical Web Mercator (OGC / EPSG:3857과 동일한 공식 계열).
	 */
	// 경위도(°) → Web Mercator(m) 단일 좌표 변환 유틸. 위도는 ±π/2 근처에서 절단해 무한대 방지.
	public static double[] lonLatToWebMercatorMeters(double lon, double lat) {
		double x = MAX_M * lon / 180.0;
		double latRad = Math.toRadians(lat);
		latRad = Math.max(Math.min(latRad, Math.PI / 2 - 1e-15), -Math.PI / 2 + 1e-15);
		double y = R * Math.log(Math.tan(Math.PI / 4.0 + latRad / 2.0));
		if (y > MAX_M) {
			y = MAX_M;
		}
		if (y < -MAX_M) {
			y = -MAX_M;
		}
		return new double[] { x, y };
	}
}
