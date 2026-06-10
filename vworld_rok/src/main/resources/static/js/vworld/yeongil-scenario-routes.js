/**************************************************************************
 * YEONGIL SCENARIO ROUTES START
 * - 시나리오1 이동·통계가 공유하는 waypoint / staging / loiter slot 정의
 * - B/C 단계 harborExit / exitSafe 좌표도 여기서 단일 관리
 **************************************************************************/

    var YEONGIL_SCENARIO_ENTRY_WAYPOINTS = [
        { lon: 129.6218, lat: 36.0260, name: "다무포 진입 시작" },
        { lon: 129.5980, lat: 36.0440, name: "다무포 해상 접근" },
        { lon: 129.593812, lat: 36.082461, name: "호미곶 동측 바다" },
        { lon: 129.5518311, lat: 36.0901856, name: "호미곶 북측 바다" },
        { lon: 129.5077045, lat: 36.082504, name: "대기구역 합류 전" }
    ];

    // 다무포 진입 시작점 남동쪽 원해상 — 레바논 선적 후 접근 대기 (기존 +280m E, -760m N 오프셋 기준)
    var YEONGIL_SCENARIO_STAGING_POINT = {
        lon: 129.6249,
        lat: 36.0192,
        name: "레바논 선적 후 접근 대기"
    };

    var YEONGIL_SCENARIO_STAGING_JITTER_METERS = 280.0;
    var YEONGIL_SCENARIO_LOITER_JITTER_METERS = 55.0;

    // B/C 단계 placeholder — harborExit / exitSafe corridor 통계·이동 공용
    var YEONGIL_SCENARIO_HARBOR_EXIT_WAYPOINTS = [
        { lon: 129.440559, lat: 36.114439, name: "항만 입구" },
        { lon: 129.431161, lat: 36.122111, name: "항만 내부 합류" },
        { lon: 129.436223, lat: 36.125308, name: "퇴항 TSS 접근" },
        { lon: 129.4399754, lat: 36.1290124, name: "퇴항 TSS 합류" },
        { lon: 129.4410, lat: 36.12962, name: "퇴항 TSS" }
    ];

    var YEONGIL_SCENARIO_EXIT_SAFE_WAYPOINTS = [
        { lon: 129.4635220, lat: 36.1481159, name: "퇴항 TSS 북쪽" },
        { lon: 129.4706742, lat: 36.1532117, name: "안전구역 접근" },
        { lon: 129.4799941, lat: 36.1542290, name: "안전구역 합류" }
    ];

    // 대기구역 loiter slot 15개 — 중심 기준 방위각·거리 (index 0 = ship 01)
    var YEONGIL_SCENARIO_WAITING_LOITER_SLOTS = [
        { bearingDeg: 205, distanceMeters: 620 },
        { bearingDeg: 228, distanceMeters: 562 },
        { bearingDeg: 251, distanceMeters: 504 },
        { bearingDeg: 274, distanceMeters: 446 },
        { bearingDeg: 297, distanceMeters: 388 },
        { bearingDeg: 320, distanceMeters: 620 },
        { bearingDeg: 343, distanceMeters: 562 },
        { bearingDeg: 6, distanceMeters: 504 },
        { bearingDeg: 29, distanceMeters: 446 },
        { bearingDeg: 52, distanceMeters: 388 },
        { bearingDeg: 75, distanceMeters: 600 },
        { bearingDeg: 98, distanceMeters: 545 },
        { bearingDeg: 121, distanceMeters: 490 },
        { bearingDeg: 144, distanceMeters: 435 },
        { bearingDeg: 167, distanceMeters: 380 }
    ];

    function cloneYeongilScenarioWaypoints(waypoints) {
        var cloned = [];
        for (var i = 0; i < waypoints.length; i++) {
            cloned.push({
                lon: waypoints[i].lon,
                lat: waypoints[i].lat,
                name: waypoints[i].name
            });
        }
        return cloned;
    }

    function buildYeongilScenarioDamupoToWaitingRoute() {
        var center = YEONGIL_WAITING_ZONE_CENTER || { lon: 129.492234, lat: 36.078503 };
        var route = cloneYeongilScenarioWaypoints(YEONGIL_SCENARIO_ENTRY_WAYPOINTS);
        route.push({
            lon: center.lon,
            lat: center.lat,
            name: "선박 대기구역"
        });
        return route;
    }

    function buildYeongilScenarioStagingPoint(random) {
        var base = YEONGIL_SCENARIO_STAGING_POINT;
        if (!random) {
            return {
                lon: base.lon,
                lat: base.lat,
                name: base.name
            };
        }
        var jitter = YEONGIL_SCENARIO_STAGING_JITTER_METERS;
        var east = (random() - 0.5) * jitter;
        var north = (random() - 0.5) * jitter;
        return offsetYeongilScenarioCoordinate(base, east, north, base.name);
    }

    var YEONGIL_SCENARIO_LOITER_MIN_SEPARATION_METERS = 75.0;
    var YEONGIL_SCENARIO_LOITER_PLACEMENT_ATTEMPTS = 48;

    function resolveYeongilScenarioWaitingZoneRadiusMeters() {
        var fallbackNm = typeof YEONGIL_WAITING_ZONE_DEFAULT_RADIUS_NM === "number"
            ? YEONGIL_WAITING_ZONE_DEFAULT_RADIUS_NM
            : 0.75;
        var radiusNm = typeof readNonNegativeNumber === "function"
            ? readNonNegativeNumber("yeongilWaitingZoneRadiusNm", fallbackNm)
            : fallbackNm;
        if (!radiusNm || radiusNm <= 0) {
            radiusNm = fallbackNm;
        }
        var nmMeters = typeof NAUTICAL_MILE_METERS === "number" ? NAUTICAL_MILE_METERS : 1852.0;
        return Math.max(50.0, radiusNm * nmMeters);
    }

    function measureYeongilScenarioLonLatDistanceMeters(lon1, lat1, lon2, lat2) {
        var scale = buildYeongilScenarioLocalScale({ lat: (lat1 + lat2) * 0.5 });
        var east = (lon2 - lon1) * scale.lon;
        var north = (lat2 - lat1) * scale.lat;
        return Math.sqrt(east * east + north * north);
    }

    function isYeongilScenarioLoiterPointSeparated(candidate, placedPoints, minSeparationMeters) {
        for (var i = 0; i < placedPoints.length; i++) {
            var existing = placedPoints[i];
            var distance = measureYeongilScenarioLonLatDistanceMeters(
                candidate.lon,
                candidate.lat,
                existing.lon,
                existing.lat
            );
            if (distance < minSeparationMeters) {
                return false;
            }
        }
        return true;
    }

    function resolveYeongilScenarioWaitingLoiterSlot(index, random) {
        var center = YEONGIL_WAITING_ZONE_CENTER || { lon: 129.492234, lat: 36.078503 };
        var slot = YEONGIL_SCENARIO_WAITING_LOITER_SLOTS[index % YEONGIL_SCENARIO_WAITING_LOITER_SLOTS.length];
        var bearing = slot.bearingDeg + (random ? (random() - 0.5) * 20.0 : 0.0);
        var distance = slot.distanceMeters + (random ? (random() - 0.5) * YEONGIL_SCENARIO_LOITER_JITTER_METERS : 0.0);
        var point = computeYeongilScenarioDestination(center.lon, center.lat, bearing, distance);
        point.name = "대기구역 slot " + (index + 1);
        return point;
    }

    function assignYeongilScenarioLoiterSlots(shipCount, random) {
        var count = Math.max(0, Math.floor(Number(shipCount) || 0));
        if (!count) {
            return [];
        }
        var center = YEONGIL_WAITING_ZONE_CENTER || { lon: 129.492234, lat: 36.078503 };
        var zoneRadius = resolveYeongilScenarioWaitingZoneRadiusMeters();
        var minDistance = Math.max(220.0, zoneRadius * 0.34);
        var maxDistance = Math.max(minDistance + 80.0, zoneRadius * 0.82);
        var slots = [];
        var placed = [];

        for (var index = 0; index < count; index++) {
            var chosen = null;
            for (var attempt = 0; attempt < YEONGIL_SCENARIO_LOITER_PLACEMENT_ATTEMPTS; attempt++) {
                var bearing = (random ? random() : Math.random()) * 360.0;
                var distance = minDistance + (random ? random() : Math.random()) * (maxDistance - minDistance);
                var candidate = computeYeongilScenarioDestination(center.lon, center.lat, bearing, distance);
                if (isYeongilScenarioLoiterPointSeparated(candidate, placed, YEONGIL_SCENARIO_LOITER_MIN_SEPARATION_METERS)) {
                    chosen = candidate;
                    break;
                }
            }
            if (!chosen) {
                chosen = resolveYeongilScenarioWaitingLoiterSlot(index, random);
            }
            chosen.name = "대기구역 slot " + (index + 1);
            slots.push(chosen);
            placed.push(chosen);
        }
        return slots;
    }

    function buildYeongilZoneShipStatsRouteDefinitions() {
        return [
            {
                group: "entry",
                leftInputId: "yeongilEntryCorridorLeftNm",
                rightInputId: "yeongilEntryCorridorRightNm",
                defaultWidthNm: 0.15,
                coordinates: cloneYeongilScenarioWaypoints(YEONGIL_SCENARIO_ENTRY_WAYPOINTS),
                appendWaitingCenter: true
            },
            {
                group: "harborExit",
                leftInputId: "yeongilHarborExitCorridorLeftNm",
                rightInputId: "yeongilHarborExitCorridorRightNm",
                defaultWidthNm: 0.08,
                coordinates: cloneYeongilScenarioWaypoints(YEONGIL_SCENARIO_HARBOR_EXIT_WAYPOINTS)
            },
            {
                group: "exitSafe",
                leftInputId: "yeongilExitSafeCorridorLeftNm",
                rightInputId: "yeongilExitSafeCorridorRightNm",
                defaultWidthNm: 0.08,
                coordinates: cloneYeongilScenarioWaypoints(YEONGIL_SCENARIO_EXIT_SAFE_WAYPOINTS)
            }
        ];
    }

    function offsetYeongilScenarioCoordinate(point, eastMeters, northMeters, name) {
        var scale = buildYeongilScenarioLocalScale(point);
        return {
            lon: point.lon + eastMeters / scale.lon,
            lat: point.lat + northMeters / scale.lat,
            name: name || point.name
        };
    }

    function buildYeongilScenarioLocalScale(point) {
        var latRad = Cesium.Math.toRadians(point.lat || 0.0);
        return {
            lat: 111132.0,
            lon: Math.max(1.0, 111320.0 * Math.cos(latRad))
        };
    }

    function computeYeongilScenarioDestination(lon, lat, bearingDegrees, distanceMeters) {
        if (typeof computeDestinationLonLat === "function") {
            return computeDestinationLonLat(lon, lat, bearingDegrees, distanceMeters);
        }
        var radius = 6378137.0;
        var bearing = Cesium.Math.toRadians(bearingDegrees);
        var angularDistance = distanceMeters / radius;
        var lat1 = Cesium.Math.toRadians(lat);
        var lon1 = Cesium.Math.toRadians(lon);
        var lat2 = Math.asin(
            Math.sin(lat1) * Math.cos(angularDistance)
            + Math.cos(lat1) * Math.sin(angularDistance) * Math.cos(bearing)
        );
        var lon2 = lon1 + Math.atan2(
            Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(lat1),
            Math.cos(angularDistance) - Math.sin(lat1) * Math.sin(lat2)
        );
        return {
            lon: Cesium.Math.toDegrees(lon2),
            lat: Cesium.Math.toDegrees(lat2)
        };
    }

/**************************************************************************
 * YEONGIL SCENARIO ROUTES END
 **************************************************************************/
