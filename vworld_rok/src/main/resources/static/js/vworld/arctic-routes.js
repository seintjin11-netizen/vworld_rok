/**************************************************************************
     * Arctic route layer START (kept separate from sea-mask and ship logic)
     * GeoJSON: /data/routes/arctic_routes.geojson — use properties.arctic_group: "nsr" | "nwp"
     **************************************************************************/
    // 북극항로 group 값이 화면에서 지원하는 네 가지 그룹인지 확인한다.
    function isKnownArcticGroup(group) {
        return group === "nsr" || group === "nwp" || group === "tsr" || group === "abr";
    }

    // 알 수 없는 group 값은 기본값 nsr로 보정한다.
    function normalizeArcticGroup(group) {
        var g = String(group || "").toLowerCase();
        return isKnownArcticGroup(g) ? g : "nsr";
    }

    // 지정한 북극항로 group이 현재 표시 대상으로 켜져 있는지 확인한다.
    function isArcticGroupEnabled(group) {
        return !!arcticGroupEnabled[normalizeArcticGroup(group)];
    }

    // 지정한 북극항로 group의 표시 여부를 상태 객체에 저장한다.
    function setArcticGroupEnabled(group, enabled) {
        arcticGroupEnabled[normalizeArcticGroup(group)] = !!enabled;
    }

    // 북극항로 group 중 하나라도 켜져 있는지 확인한다.
    function hasAnyArcticGroupEnabled() {
        return !!(arcticGroupEnabled.nsr || arcticGroupEnabled.nwp || arcticGroupEnabled.tsr || arcticGroupEnabled.abr);
    }

    // 모든 북극항로 group이 켜져 있는지 확인한다.
    function areAllArcticGroupsEnabled() {
        return !!(arcticGroupEnabled.nsr && arcticGroupEnabled.nwp && arcticGroupEnabled.tsr && arcticGroupEnabled.abr);
    }

    var ARCTIC_ROUTE_GROUP_ORDER = ["nsr", "nwp", "tsr", "abr"];
    var ARCTIC_ROUTE_GROUP_SETTINGS = {
        nsr: {
            cardId: "arcticCorridorSettingsNsr",
            leftInputId: "arcticCorridorNsrLeftNm",
            rightInputId: "arcticCorridorNsrRightNm",
            colorInputId: "arcticCorridorNsrColor",
            alphaInputId: "arcticCorridorNsrAlpha",
            defaultColor: "#ff2d2d"
        },
        nwp: {
            cardId: "arcticCorridorSettingsNwp",
            leftInputId: "arcticCorridorNwpLeftNm",
            rightInputId: "arcticCorridorNwpRightNm",
            colorInputId: "arcticCorridorNwpColor",
            alphaInputId: "arcticCorridorNwpAlpha",
            defaultColor: "#3498db"
        },
        tsr: {
            cardId: "arcticCorridorSettingsTsr",
            leftInputId: "arcticCorridorTsrLeftNm",
            rightInputId: "arcticCorridorTsrRightNm",
            colorInputId: "arcticCorridorTsrColor",
            alphaInputId: "arcticCorridorTsrAlpha",
            defaultColor: "#9b59b6"
        },
        abr: {
            cardId: "arcticCorridorSettingsAbr",
            leftInputId: "arcticCorridorAbrLeftNm",
            rightInputId: "arcticCorridorAbrRightNm",
            colorInputId: "arcticCorridorAbrColor",
            alphaInputId: "arcticCorridorAbrAlpha",
            defaultColor: "#2ecc71"
        }
    };

    function getArcticRouteGroupSettings(group) {
        return ARCTIC_ROUTE_GROUP_SETTINGS[normalizeArcticGroup(group)] || ARCTIC_ROUTE_GROUP_SETTINGS.nsr;
    }

    function readArcticCorridorSettings(group) {
        var config = getArcticRouteGroupSettings(group);
        return {
            leftNm: readNonNegativeNumber(config.leftInputId, 30),
            rightNm: readNonNegativeNumber(config.rightInputId, 30),
            color: parseCesiumColor(readCssColor(config.colorInputId, config.defaultColor), config.defaultColor),
            alpha: readClampedNumber(config.alphaInputId, 0.30, 0.05, 0.75)
        };
    }

    // GeoJSON feature의 속성에서 nsr/nwp/tsr/abr group을 추론한다.
    function getArcticGroupFromFeature(feature) {
        var p = feature && feature.properties ? feature.properties : {};
        if (p.arctic_group) {
            var g = String(p.arctic_group).toLowerCase();
            if (isKnownArcticGroup(g)) {
                return g;
            }
        }
        var rn = String(p.route_name || "");
        if (/^NWP/i.test(rn) || rn.indexOf("NWP_") === 0) {
            return "nwp";
        }
        if (/^NSR/i.test(rn) || rn.indexOf("NSR_") === 0) {
            return "nsr";
        }
        if (/^TSR/i.test(rn) || rn.indexOf("TSR_") === 0) {
            return "tsr";
        }
        if (/^ABR/i.test(rn) || rn.indexOf("ABR_") === 0) {
            return "abr";
        }
        var dn = String(p.display_name || "");
        if (/Transpolar|TSR/i.test(dn)) {
            return "tsr";
        }
        if (/Arctic Bridge|ABR/i.test(dn)) {
            return "abr";
        }
        if (/Northwest|북서/i.test(dn)) {
            return "nwp";
        }
        if (/Northern Sea|Northeast|북동/i.test(dn)) {
            return "nsr";
        }
        return "nsr";
    }

    // 각 북극항로 group의 전체 경위도 bbox를 누적 확장한다.
    function expandArcticGroupBounds(group, lon, lat) {
        group = normalizeArcticGroup(group);
        var b = arcticGroupBounds[group];
        if (!b) {
            var init = { west: lon, south: lat, east: lon, north: lat };
            arcticGroupBounds[group] = init;
            return;
        }
        b.west = Math.min(b.west, lon);
        b.south = Math.min(b.south, lat);
        b.east = Math.max(b.east, lon);
        b.north = Math.max(b.north, lat);
    }

    // 북극항로 GeoJSON을 한 번 로드하고 callback을 실행한다.
    function ensureArcticRoutesData(done) {
        var join = ARCTIC_ROUTES_URL.indexOf("?") >= 0 ? "&" : "?";
        var url = ARCTIC_ROUTES_URL + join + "_cb=" + Date.now();
        fetch(url, { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (geojson) {
                arcticRouteGeoJson = geojson;
                if (done) {
                    done();
                }
            })
            .catch(function (e) {
                console.error(e);
                alert("북극 항로 GeoJSON 로드 실패: " + ARCTIC_ROUTES_URL);
                updateArcticRouteUi();
            });
    }

    // 현재 켜진 북극항로 group에 맞춰 항로 선/라벨/점과 corridor를 다시 그린다.
    function rebuildArcticRouteDisplay() {
        if (!viewer || !viewer.entities) {
            return;
        }
        removeArcticCorridor();
        for (var r = 0; r < arcticRouteEntities.length; r++) {
            try {
                viewer.entities.remove(arcticRouteEntities[r]);
            } catch (e) {
                console.warn(e);
            }
        }
        arcticRouteEntities = [];
        arcticGroupBounds.nsr = null;
        arcticGroupBounds.nwp = null;
        arcticGroupBounds.tsr = null;
        arcticGroupBounds.abr = null;

        if (!hasAnyArcticGroupEnabled()) {
            arcticRouteVisible = false;
            updateArcticRouteUi();
            requestSceneRender();
            return;
        }
        if (!arcticRouteGeoJson) {
            arcticRouteVisible = false;
            updateArcticRouteUi();
            requestSceneRender();
            return;
        }

        var features = arcticRouteGeoJson.features || [];
        for (var j = 0; j < features.length; j++) {
            var feat = features[j];
            var group = getArcticGroupFromFeature(feat);
            if (!isArcticGroupEnabled(group)) {
                continue;
            }
            addArcticRouteFeature(feat, group);
        }
        arcticRouteVisible = hasAnyArcticGroupEnabled();
        redrawArcticCorridorFromInputs();
        updateArcticRouteUi();
        requestSceneRender();
    }

    // 지정한 북극항로 group을 켜고 화면에 반영한다.
    function applyArcticRouteGroup(group) {
        if (!viewer || !viewer.entities) {
            return;
        }
        ensureArcticRoutesData(function () {
            setArcticGroupEnabled(group, true);
            rebuildArcticRouteDisplay();
        });
    }

    // 지정한 북극항로 group을 끄고 화면에서 제거한다.
    function removeArcticRouteGroup(group) {
        setArcticGroupEnabled(group, false);
        if (!viewer) {
            updateArcticRouteUi();
            return;
        }
        rebuildArcticRouteDisplay();
    }

    // 전체 선택 checkbox 값을 모든 북극항로 group에 적용한다.
    function toggleAllArcticRoutesFromCheckbox(checked) {
        setAllArcticRouteGroups(!!checked);
    }

    // 네 가지 북극항로 group을 한 번에 켜거나 끈다.
    function setAllArcticRouteGroups(enabled) {
        var groups = ["nsr", "nwp", "tsr", "abr"];
        if (enabled) {
            if (!viewer || !viewer.entities) {
                for (var e = 0; e < groups.length; e++) {
                    setArcticGroupEnabled(groups[e], true);
                }
                updateArcticRouteUi();
                return;
            }
            ensureArcticRoutesData(function () {
                for (var i = 0; i < groups.length; i++) {
                    setArcticGroupEnabled(groups[i], true);
                }
                rebuildArcticRouteDisplay();
            });
            return;
        }

        for (var j = 0; j < groups.length; j++) {
            setArcticGroupEnabled(groups[j], false);
        }
        if (!viewer) {
            updateArcticRouteUi();
            return;
        }
        rebuildArcticRouteDisplay();
    }

    // NSR 북극항로를 켠다.
    function applyArcticNsrOn() {
        applyArcticRouteGroup("nsr");
    }

    // NWP 북극항로를 켠다.
    function applyArcticNwpOn() {
        applyArcticRouteGroup("nwp");
    }

    // TSR 항로를 켠다.
    function applyArcticTsrOn() {
        applyArcticRouteGroup("tsr");
    }

    // ABR 항로를 켠다.
    function applyArcticAbrOn() {
        applyArcticRouteGroup("abr");
    }

    // NSR 북극항로를 끈다.
    function removeArcticNsr() {
        removeArcticRouteGroup("nsr");
    }

    // NWP 북극항로를 끈다.
    function removeArcticNwp() {
        removeArcticRouteGroup("nwp");
    }

    // TSR 항로를 끈다.
    function removeArcticTsr() {
        removeArcticRouteGroup("tsr");
    }

    // ABR 항로를 끈다.
    function removeArcticAbr() {
        removeArcticRouteGroup("abr");
    }

    // GeoJSON LineString 하나를 Cesium polyline/waypoint/label entity로 추가한다.
    function addArcticRouteFeature(feature, group) {
        if (!feature || !feature.geometry || feature.geometry.type !== "LineString") {
            return;
        }
        var coords = feature.geometry.coordinates || [];
        if (coords.length < 2) {
            return;
        }
        if (!group) {
            group = getArcticGroupFromFeature(feature);
        }

        var props = feature.properties || {};
        var positions = [];
        for (var i = 0; i < coords.length; i++) {
            var lon = Number(coords[i][0]);
            var lat = Number(coords[i][1]);
            if (isNaN(lon) || isNaN(lat)) {
                continue;
            }
            positions.push(Cesium.Cartesian3.fromDegrees(lon, lat, ARCTIC_ROUTE_BOUNDARY_HEIGHT_METERS));
            expandArcticGroupBounds(group, lon, lat);
        }
        if (positions.length < 2) {
            return;
        }

        var color = resolveArcticDisplayColorFromProps(props, group);
        var width = props.width || 4;
        var routeName = props.display_name || props.route_name || "Arctic Route";
        var routeMaterial = props.dash
            ? new Cesium.PolylineDashMaterialProperty({
                color: color.withAlpha(0.92),
                dashLength: 24.0
            })
            : color.withAlpha(0.88);
        var routeLine = viewer.entities.add({
            name: routeName,
            polyline: {
                positions: positions,
                width: width,
                clampToGround: false,
                material: routeMaterial
            }
        });
        arcticRouteEntities.push(routeLine);

        for (var j = 0; j < coords.length; j++) {
            addArcticRouteWaypoint(coords[j], props, j, coords.length, color);
        }
        addArcticRouteLabel(resolveArcticRouteLabelCoordinate(coords, props), routeName, color);
    }

    // GeoJSON에 label_coordinate가 있으면 라벨을 그 좌표에 두고, 없으면 기존처럼 중간 waypoint를 쓴다.
    function resolveArcticRouteLabelCoordinate(coords, props) {
        var labelCoord = props && props.label_coordinate;
        if (labelCoord && labelCoord.length >= 2) {
            return labelCoord;
        }
        return coords[Math.floor(coords.length / 2)];
    }

    // 북극항로의 각 waypoint 점을 Cesium point entity로 추가한다.
    function addArcticRouteWaypoint(coord, props, index, total, routeColor) {
        var lon = Number(coord[0]);
        var lat = Number(coord[1]);
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        var isEndpoint = index === 0 || index === total - 1;
        var point = viewer.entities.add({
            name: (props.route_name || "Arctic Route") + " waypoint",
            position: Cesium.Cartesian3.fromDegrees(lon, lat, ARCTIC_ROUTE_WAYPOINT_HEIGHT_METERS),
            point: {
                pixelSize: isEndpoint ? 9 : 6,
                color: isEndpoint ? Cesium.Color.WHITE : (routeColor || parseCesiumColor(props.color, "#FF0000")),
                outlineColor: routeColor || parseCesiumColor(props.color, "#FF0000"),
                outlineWidth: 2
            }
        });
        arcticRouteEntities.push(point);
    }

    // 북극항로 중간 지점에 항로명 라벨을 추가한다.
    function addArcticRouteLabel(coord, routeName, color) {
        var lon = Number(coord[0]);
        var lat = Number(coord[1]);
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        var label = viewer.entities.add({
            name: routeName + " label",
            position: Cesium.Cartesian3.fromDegrees(lon, lat, ARCTIC_ROUTE_LABEL_HEIGHT_METERS),
            label: {
                text: routeName,
                font: "16px sans-serif",
                fillColor: color,
                outlineColor: Cesium.Color.fromCssColorString("#0b1f33"),
                outlineWidth: 4,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                pixelOffset: new Cesium.Cartesian2(0, -24),
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 15000000.0)
            }
        });
        arcticRouteEntities.push(label);
    }

    // corridor 폭/색상/투명도 입력값 변경을 현재 켜진 항로에 다시 적용한다.
    function redrawArcticRouteSettingsFromInputs() {
        if (!arcticRouteVisible || !arcticRouteGeoJson || !viewer || !viewer.entities) {
            updateArcticRouteUi();
            requestSceneRender();
            return;
        }
        rebuildArcticRouteDisplay();
    }

    function redrawArcticCorridorFromInputs() {
        if (!arcticRouteVisible || !arcticRouteGeoJson || !viewer || !viewer.entities) {
            return;
        }
        removeArcticCorridor();

        var features = arcticRouteGeoJson.features || [];
        for (var i = 0; i < features.length; i++) {
            var feat = features[i];
            var group = getArcticGroupFromFeature(feat);
            if (!isArcticGroupEnabled(group)) {
                continue;
            }
            addArcticCorridorForFeature(feat, readArcticCorridorSettings(group));
        }
        requestSceneRender();
    }

    // 항로 LineString 주변에 좌우 해리 폭을 가진 corridor 면과 경계선을 만든다.
    function addArcticCorridorForFeature(feature, settings) {
        if (!feature || !feature.geometry || feature.geometry.type !== "LineString") {
            return;
        }
        var coords = feature.geometry.coordinates || [];
        if (coords.length < 2) {
            return;
        }

        var props = feature.properties || {};
        var group = getArcticGroupFromFeature(feature);
        var routeSettings = settings || readArcticCorridorSettings(group);
        var color = routeSettings.color || resolveArcticDisplayColorFromProps(props, group);
        var alpha = routeSettings.alpha;
        var leftMeters = routeSettings.leftNm * NAUTICAL_MILE_METERS;
        var rightMeters = routeSettings.rightNm * NAUTICAL_MILE_METERS;
        if ((leftMeters + rightMeters) <= 0) {
            return;
        }

        var routeName = props.display_name || props.route_name || "Arctic Route";
        var sampledCenter = buildSampledRoutePoints(coords, ARCTIC_ROUTE_SAMPLE_STEP_METERS);
        if (!sampledCenter || sampledCenter.length < 2) {
            return;
        }
        sampledCenter = smoothRoutePointsOnGlobe(sampledCenter, ARCTIC_ROUTE_SMOOTHING_ITERATIONS);

        var fillBoundaryPair = buildRouteSegmentBoundaryPairPositions(
            sampledCenter,
            leftMeters,
            rightMeters,
            ARCTIC_ROUTE_FILL_HEIGHT_METERS
        );
        var boundaryPair = buildRouteSegmentBoundaryPairPositions(
            sampledCenter,
            leftMeters,
            rightMeters,
            ARCTIC_ROUTE_BOUNDARY_HEIGHT_METERS
        );

        addArcticCorridorFill(fillBoundaryPair, color, alpha, routeName);
        addArcticCorridorBoundaryLine(boundaryPair.left, color, "left", alpha);
        addArcticCorridorBoundaryLine(boundaryPair.right, color, "right", alpha);
    }

    // 원본 경위도 배열을 일정 간격 샘플 segment 목록으로 나눈다.
    // 샘플 중심선에서 좌우 offset 경계 좌표 배열을 계산한다.
    function buildRouteSegmentBoundaryPairPositions(samples, leftMeters, rightMeters, height) {
        if (!samples || samples.length < 2) {
            return { left: [], right: [] };
        }

        var leftPositions = [];
        var rightPositions = [];
        for (var i = 0; i < samples.length; i++) {
            var tangent = computeRouteCenterTangent(samples, i);
            var leftNormal = leftNormal2D(tangent);
            pushDistinctCartesianPosition(
                leftPositions,
                projectLocalOffsetToWorld(samples[i], scaleVector2D(leftNormal, leftMeters), height),
                0.25
            );
            pushDistinctCartesianPosition(
                rightPositions,
                projectLocalOffsetToWorld(samples[i], scaleVector2D(leftNormal, -rightMeters), height),
                0.25
            );
        }
        return {
            left: leftPositions,
            right: rightPositions
        };
    }

    // Cesium corridor는 중심선 기준 폭을 쓰므로, 좌우 폭이 다르면 중심선을 필요한 만큼 이동한다.
    // 항로 전체를 지구 곡면 거리 기준으로 샘플링하고 부드럽게 보정한다.
    // Cesium corridor는 중심선을 기준으로 폭을 펼치므로, 좌우 폭이 다르면 중심선을 필요한 만큼 옮긴다.
    function buildSampledRoutePoints(coords, stepMeters) {
        var basePoints = parseRoutePoints(coords);
        if (basePoints.length < 2) {
            return basePoints;
        }

        var sampled = [];
        for (var i = 0; i < basePoints.length - 1; i++) {
            var segmentPoints = sampleRouteSegmentPoints(basePoints[i], basePoints[i + 1], stepMeters);
            for (var j = 0; j < segmentPoints.length; j++) {
                if (i > 0 && j === 0) {
                    continue;
                }
                sampled.push(segmentPoints[j]);
            }
        }
        return sampled;
    }

    // Cesium Cartesian3 좌표에서 Chaikin 방식으로 항로 샘플을 부드럽게 만든다.
    function smoothRoutePointsOnGlobe(points, iterations) {
        if (!points || points.length < 3 || !iterations || iterations <= 0) {
            return points;
        }
        var ellipsoid = Cesium.Ellipsoid.WGS84;
        var current = [];
        for (var i = 0; i < points.length; i++) {
            current.push(routePointToSurfaceCartesian(points[i]));
        }

        for (var iter = 0; iter < iterations; iter++) {
            if (current.length < 3) {
                break;
            }
            var next = [current[0]];
            for (var j = 0; j < current.length - 1; j++) {
                var p0 = current[j];
                var p1 = current[j + 1];

                var q = new Cesium.Cartesian3(
                    (0.75 * p0.x) + (0.25 * p1.x),
                    (0.75 * p0.y) + (0.25 * p1.y),
                    (0.75 * p0.z) + (0.25 * p1.z)
                );
                var r = new Cesium.Cartesian3(
                    (0.25 * p0.x) + (0.75 * p1.x),
                    (0.25 * p0.y) + (0.75 * p1.y),
                    (0.25 * p0.z) + (0.75 * p1.z)
                );
                next.push(ellipsoid.scaleToGeodeticSurface(q) || q);
                next.push(ellipsoid.scaleToGeodeticSurface(r) || r);
            }
            next.push(current[current.length - 1]);
            current = next;
        }

        var smoothed = [];
        for (var k = 0; k < current.length; k++) {
            var cartographic = ellipsoid.cartesianToCartographic(current[k]);
            if (!cartographic) {
                continue;
            }
            smoothed.push({
                lon: normalizeLongitudeDegrees(Cesium.Math.toDegrees(cartographic.longitude)),
                lat: Cesium.Math.toDegrees(cartographic.latitude)
            });
        }
        return smoothed.length >= 2 ? smoothed : points;
    }

    // 두 경위도 지점 사이를 EllipsoidGeodesic으로 일정 거리마다 보간한다.
    function sampleRouteSegmentPoints(start, end, stepMeters) {
        var startCarto = Cesium.Cartographic.fromDegrees(start.lon, start.lat);
        var endCarto = Cesium.Cartographic.fromDegrees(end.lon, end.lat);
        var geodesic = new Cesium.EllipsoidGeodesic(startCarto, endCarto);
        var surfaceDistance = geodesic.surfaceDistance;
        if (!isFinite(surfaceDistance) || surfaceDistance <= 0.01) {
            return [start, end];
        }

        var sampleCount = Math.max(1, Math.ceil(surfaceDistance / Math.max(1.0, stepMeters)));
        var sampled = [];
        for (var i = 0; i <= sampleCount; i++) {
            var fraction = i / sampleCount;
            var carto = geodesic.interpolateUsingFraction(fraction);
            sampled.push({
                lon: normalizeLongitudeDegrees(Cesium.Math.toDegrees(carto.longitude)),
                lat: Cesium.Math.toDegrees(carto.latitude)
            });
        }
        return sampled;
    }

    // GeoJSON 좌표 배열 또는 {lon,lat} 배열을 내부 route point 배열로 변환한다.
    function parseRoutePoints(coords) {
        var points = [];
        for (var i = 0; i < coords.length; i++) {
            var coord = coords[i];
            var lon = Number(coord && coord.lon !== undefined ? coord.lon : coord[0]);
            var lat = Number(coord && coord.lat !== undefined ? coord.lat : coord[1]);
            if (isNaN(lon) || isNaN(lat)) {
                continue;
            }
            points.push({
                lon: normalizeLongitudeDegrees(lon),
                lat: lat
            });
        }
        return points;
    }

    // 특정 항로 지점의 ENU 로컬 좌표계와 앞뒤 진행 방향을 계산한다.
    function buildRouteLocalContext(points, index) {
        var current = routePointToSurfaceCartesian(points[index]);
        var transform = Cesium.Transforms.eastNorthUpToFixedFrame(current);
        var inverse = Cesium.Matrix4.inverseTransformation(transform, new Cesium.Matrix4());
        var prevDir = null;
        var nextDir = null;

        if (index > 0) {
            prevDir = normalizeVector2D(extractLocalDirection(inverse, points[index - 1], true));
        }
        if (index < points.length - 1) {
            nextDir = normalizeVector2D(extractLocalDirection(inverse, points[index + 1], false));
        }

        return {
            transform: transform,
            prevDir: prevDir,
            nextDir: nextDir
        };
    }

    // 전역 좌표 지점을 로컬 좌표로 변환해 진행 방향 벡터를 뽑는다.
    function extractLocalDirection(inverseTransform, point, reverse) {
        var local = Cesium.Matrix4.multiplyByPoint(
            inverseTransform,
            routePointToSurfaceCartesian(point),
            new Cesium.Cartesian3()
        );
        var vector = {
            x: reverse ? -local.x : local.x,
            y: reverse ? -local.y : local.y
        };
        return vector;
    }

    // 항로 중심선의 현재 지점 접선 방향을 계산한다.
    function computeRouteCenterTangent(points, index) {
        var localContext = buildRouteLocalContext(points, index);
        if (!localContext) {
            return { x: 1.0, y: 0.0 };
        }
        if (localContext.prevDir && localContext.nextDir) {
            var combined = normalizeVector2D({
                x: localContext.prevDir.x + localContext.nextDir.x,
                y: localContext.prevDir.y + localContext.nextDir.y
            });
            if (Math.abs(combined.x) > 0.000001 || Math.abs(combined.y) > 0.000001) {
                return combined;
            }
            return localContext.nextDir;
        }
        if (localContext.nextDir) {
            return localContext.nextDir;
        }
        if (localContext.prevDir) {
            return localContext.prevDir;
        }
        return { x: 1.0, y: 0.0 };
    }

    // 경위도 route point를 지표면 Cartesian3 좌표로 변환한다.
    function routePointToSurfaceCartesian(point) {
        return Cesium.Cartesian3.fromDegrees(point.lon, point.lat, 0.0);
    }

    // 로컬 좌우 offset을 다시 Cesium 전역 좌표로 투영한다.
    function projectLocalOffsetToWorld(point, localOffset, height) {
        var origin = routePointToSurfaceCartesian(point);
        var transform = Cesium.Transforms.eastNorthUpToFixedFrame(origin);
        var offsetPoint = Cesium.Matrix4.multiplyByPoint(
            transform,
            new Cesium.Cartesian3(localOffset.x, localOffset.y, 0.0),
            new Cesium.Cartesian3()
        );
        var cartographic = Cesium.Ellipsoid.WGS84.cartesianToCartographic(offsetPoint);
        if (!cartographic) {
            return offsetPoint;
        }
        return Cesium.Cartesian3.fromRadians(
            cartographic.longitude,
            cartographic.latitude,
            height
        );
    }

    // 로컬 offset 결과를 lon/lat으로 돌려준다. 스티커형 polygon은 위치와 height를 분리해야 안정적으로 붙는다.
    // 2D 벡터를 단위 벡터로 정규화한다.
    function normalizeVector2D(v) {
        var len = Math.sqrt((v.x * v.x) + (v.y * v.y));
        if (len <= 0.000001) {
            return { x: 0.0, y: 0.0 };
        }
        return { x: v.x / len, y: v.y / len };
    }

    // 2D 진행 방향 기준 왼쪽 법선 벡터를 구한다.
    function leftNormal2D(v) {
        return {
            x: -v.y,
            y: v.x
        };
    }

    // 2D 벡터에 스칼라 값을 곱한다.
    function scaleVector2D(v, scalar) {
        return {
            x: v.x * scalar,
            y: v.y * scalar
        };
    }

    // 2D 벡터 외적의 z 성분을 계산해 회전 방향 판단에 쓴다.
    // 직전 좌표와 충분히 떨어진 경우에만 좌표 배열에 추가한다.
    function pushDistinctCartesianPosition(positions, candidate, epsilonMeters) {
        if (!candidate) {
            return;
        }
        if (!positions.length) {
            positions.push(candidate);
            return;
        }
        var last = positions[positions.length - 1];
        if (Cesium.Cartesian3.distance(last, candidate) > epsilonMeters) {
            positions.push(candidate);
        }
    }

    // corridor 좌우 경계선을 Cesium polyline entity로 추가한다.
    // 긴 corridor 하나로 그리면 급격한 꺾임/고위도 구간에서 Cesium 삼각분할이 찢어진다.
    // 그래서 항로 면만 짧은 사각 폴리곤 조각으로 나눠 바다 위에 덮는다.
    // 항로 폭 면은 Cesium corridor 하나로 처리한다. 스티커형 GroundPrimitive보다 가볍고 이전 방식에 가깝다.
    // Active fill path: polygon strips based on the left/right boundary arrays.
    function addArcticCorridorFill(boundaryPair, color, alpha, routeName) {
        if (!boundaryPair || !boundaryPair.left || !boundaryPair.right) {
            return;
        }

        var left = boundaryPair.left;
        var right = boundaryPair.right;
        var maxIndex = Math.min(left.length, right.length) - 1;
        if (maxIndex < 1) {
            return;
        }

        var chunkPointCount = 48;
        var stride = chunkPointCount - 1;
        var partIndex = 0;
        for (var start = 0; start < maxIndex; start += stride) {
            var end = Math.min(maxIndex, start + chunkPointCount - 1);
            if (end <= start) {
                continue;
            }
            addArcticCorridorFillRing(left, right, start, end, color, alpha, routeName, partIndex++);
            if (end >= maxIndex) {
                break;
            }
        }
    }

    function addArcticCorridorFillRing(left, right, start, end, color, alpha, routeName, partIndex) {
        var ring = [];
        for (var i = start; i <= end; i++) {
            ring.push(left[i]);
        }
        for (var j = end; j >= start; j--) {
            ring.push(right[j]);
        }
        if (ring.length < 4) {
            return;
        }

        var fill = viewer.entities.add({
            name: routeName + " corridor fill " + partIndex,
            polygon: {
                hierarchy: new Cesium.PolygonHierarchy(ring),
                perPositionHeight: true,
                material: new Cesium.ColorMaterialProperty(color.withAlpha(alpha)),
                outline: false,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined,
                granularity: Cesium.Math.toRadians(0.05)
            }
        });
        arcticCorridorEntities.push(fill);
    }

    // 한 segment 기준 좌우 폭을 계산해서 [좌측 시작, 좌측 끝, 우측 끝, 우측 시작] 스티커 좌표를 만든다.
    // Polygon 자체 height를 쓰기 위해 여기서는 높이가 없는 lon/lat 위치만 넘긴다.
    // point 기준 ENU 좌표계에서 neighbor 방향을 구한다. reverse=true면 neighbor->point 방향으로 뒤집는다.
    function addArcticCorridorBoundaryLine(positions, color, side, alpha) {
        if (positions.length < 2) {
            return;
        }
        var edge = viewer.entities.add({
            name: "Arctic route corridor " + side + " boundary",
            polyline: {
                positions: positions,
                width: 2,
                clampToGround: false,
                material: color.withAlpha(Math.min(0.95, alpha + 0.45)),
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        arcticCorridorEntities.push(edge);
    }

    // Cesium 내장 corridor 도형으로 항로대를 그려 긴 polygon 삼각분할 스크래치와 급회전 모서리 튐을 줄인다.
    // Cartesian3 좌표 배열을 중복을 줄이며 다른 배열에 이어 붙인다.
    // corridor 좌우 경계선을 하나의 polygon ring으로 묶어 면을 채운다.
    // 항로 segment가 만나는 waypoint 주변의 corridor 연결부 좌표를 만든다.
    // waypoint 기준 이전/다음 segment 방향 벡터를 계산한다.
    // 안쪽 회전부의 두 offset 선 교점을 찾아 자연스러운 연결 offset을 만든다.
    // 두 offset 직선의 교점을 계산하되 지나치게 먼 교점은 버린다.
    // 바깥쪽 회전부를 부드럽게 잇는 원호 offset 목록을 만든다.
    // waypoint 주변 join offset들을 실제 Cesium 좌표로 변환한다.
    // 좌측 경계와 역순 우측 경계를 합쳐 polygon ring을 구성한다.
    // 현재 그려진 모든 북극항로 corridor entity를 제거한다.
    function removeArcticCorridor() {
        if (viewer && viewer.entities) {
            for (var i = 0; i < arcticCorridorEntities.length; i++) {
                try {
                    if (!viewer.entities.remove(arcticCorridorEntities[i])
                            && viewer.scene
                            && viewer.scene.groundPrimitives
                            && typeof viewer.scene.groundPrimitives.remove === "function") {
                        viewer.scene.groundPrimitives.remove(arcticCorridorEntities[i]);
                    }
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        arcticCorridorEntities = [];
    }

    // group bbox가 유효하면 해당 영역으로, 아니면 기본 좌표로 카메라를 이동한다.
    function flyToArcticRectOrDefault(rectBounds, defaultLon, defaultLat, defaultHeight) {
        if (rectBounds && isFinite(rectBounds.west) && isFinite(rectBounds.east)
                && isFinite(rectBounds.south) && isFinite(rectBounds.north)
                && rectBounds.east > rectBounds.west
                && rectBounds.north > rectBounds.south) {
            var lonSpanDeg = rectBounds.east - rectBounds.west;
            if (lonSpanDeg > 0 && lonSpanDeg <= 200) {
                var rect = Cesium.Rectangle.fromDegrees(
                    rectBounds.west,
                    rectBounds.south,
                    rectBounds.east,
                    rectBounds.north
                );
                try {
                    viewer.camera.flyTo({
                        destination: rect,
                        duration: 1.6
                    });
                    return;
                } catch (e) {
                    console.warn("arctic camera flyTo to rectangle failed", e);
                }
            }
        }
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(defaultLon, defaultLat, defaultHeight),
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(-82),
                roll: 0
            },
            duration: 1.6
        });
    }

    // 지정한 북극항로 group을 필요 시 켜고 그 영역으로 카메라를 이동한다.
    function moveToArcticGroup(group, defaultLon, defaultLat, defaultHeight) {
        if (!viewer || !viewer.camera) {
            return;
        }
        group = normalizeArcticGroup(group);
        var doFly = function () {
            flyToArcticRectOrDefault(arcticGroupBounds[group], defaultLon, defaultLat, defaultHeight);
        };
        if (!arcticRouteGeoJson) {
            ensureArcticRoutesData(function () {
                if (!isArcticGroupEnabled(group)) {
                    setArcticGroupEnabled(group, true);
                }
                rebuildArcticRouteDisplay();
                doFly();
            });
            return;
        }
        if (!isArcticGroupEnabled(group)) {
            setArcticGroupEnabled(group, true);
            rebuildArcticRouteDisplay();
        }
        doFly();
    }

    // NSR 북극항로 영역으로 카메라를 이동한다.
    function moveToArcticNsr() {
        moveToArcticGroup("nsr", 104.0, 74.0, 5200000);
    }

    // NWP 북극항로 영역으로 카메라를 이동한다.
    function moveToArcticNwp() {
        moveToArcticGroup("nwp", -116.0, 72.0, 2200000);
    }

    // TSR 항로 영역으로 카메라를 이동한다.
    function moveToArcticTsr() {
        moveToArcticGroup("tsr", -90.0, 86.0, 6500000);
    }

    // ABR 항로 영역으로 카메라를 이동한다.
    function moveToArcticAbr() {
        moveToArcticGroup("abr", -45.0, 66.0, 5200000);
    }

    // 북극항로 group별 ON/OFF/이동 버튼 UI 상태를 갱신한다.
    function updateArcticRouteButton(buttonId, group) {
        var button = document.getElementById(buttonId);
        var enabled = isArcticGroupEnabled(group);
        if (button) {
            if (enabled) {
                button.classList.add("active");
            } else {
                button.classList.remove("active");
            }
        }
        var offButtonIds = {
            nsr: "arcticNsrOffButton",
            nwp: "arcticNwpOffButton",
            tsr: "arcticTsrOffButton",
            abr: "arcticAbrOffButton"
        };
        var moveButtonIds = {
            nsr: "moveArcticNsrButton",
            nwp: "moveArcticNwpButton",
            tsr: "moveArcticTsrButton",
            abr: "moveArcticAbrButton"
        };
        setButtonActive(offButtonIds[group], !enabled);
        setElementDisabled(moveButtonIds[group], !enabled);
    }

    // 북극항로 전체 선택 checkbox의 checked/indeterminate 상태를 갱신한다.
    function updateArcticAllToggle() {
        var checkbox = document.getElementById("arcticAllToggle");
        if (!checkbox) {
            return;
        }
        var anyEnabled = hasAnyArcticGroupEnabled();
        var allEnabled = areAllArcticGroupsEnabled();
        checkbox.checked = allEnabled;
        checkbox.indeterminate = anyEnabled && !allEnabled;
    }

    // 북극항로 관련 버튼과 corridor 입력 컨트롤 상태를 전체 갱신한다.
    function updateArcticRouteUi() {
        updateArcticRouteButton("arcticNsrOnButton", "nsr");
        updateArcticRouteButton("arcticNwpOnButton", "nwp");
        updateArcticRouteButton("arcticTsrOnButton", "tsr");
        updateArcticRouteButton("arcticAbrOnButton", "abr");
        updateArcticAllToggle();
        updateArcticCorridorSettingsUi();
        var controls = document.getElementById("arcticCorridorControls");
        if (controls) {
            controls.classList.remove("control-disabled");
            if (hasAnyArcticGroupEnabled()) {
                controls.classList.add("active");
            } else {
                controls.classList.remove("active");
            }
        }
    }

    // 항로별 설정 카드는 해당 항로가 켜졌을 때만 편집 가능하게 맞춘다.
    function updateArcticCorridorSettingsUi() {
        for (var i = 0; i < ARCTIC_ROUTE_GROUP_ORDER.length; i++) {
            var group = ARCTIC_ROUTE_GROUP_ORDER[i];
            var config = getArcticRouteGroupSettings(group);
            var enabled = isArcticGroupEnabled(group);
            setControlGroupDisabled(config.cardId, !enabled);
            var card = document.getElementById(config.cardId);
            if (!card) {
                continue;
            }
            if (enabled) {
                card.classList.add("active");
            } else {
                card.classList.remove("active");
            }
        }
    }

    // 항로 선/면 색상은 항로별 UI 설정을 우선 사용하고, input이 없을 때만 GeoJSON color로 fallback한다.
    function resolveArcticDisplayColorFromProps(props, group) {
        var config = getArcticRouteGroupSettings(group);
        var input = document.getElementById(config.colorInputId);
        if (input) {
            return parseCesiumColor(readCssColor(config.colorInputId, config.defaultColor), config.defaultColor);
        }
        var p = props || {};
        if (p.color) {
            return parseCesiumColor(p.color, "#FF0000");
        }
        return parseCesiumColor(config.defaultColor, config.defaultColor);
    }

    /**************************************************************************
     * Arctic route layer END
     **************************************************************************/
