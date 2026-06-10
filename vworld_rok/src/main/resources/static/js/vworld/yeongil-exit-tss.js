/**************************************************************************
 * YEONGIL EXIT TSS LAYER START
 * - 연일만항 북쪽 임시 퇴항 통항분리선 (전쟁 시나리오 가이드, S-57 비포함)
 * - 기존 포항 TSS GeoJSON을 그대로 가져와 좌우반전(+축소) 복제 후 새 중심에 배치
 * - 렌더 로직은 pohang-tss.js와 동일 패턴, entity만 독립 관리
 * - 상태/상수: app-state.js YEONGIL EXIT TSS 블록
 **************************************************************************/
    var YEONGIL_EXIT_TSS_LAYER_ORDER = ["twrTPT", "tssLPT", "tssBND", "tseLNE"];
    var YEONGIL_EXIT_TSS_LAYER_STYLE = {
        tssLPT: {
            displayName: "Exit TSS lane part",
            fill: "#ffb347",
            fillAlpha: 0.34,
            outline: "#ff8c1a",
            outlineAlpha: 0.94,
            outlineWidth: 3.0,
            dashed: true,
            dashLength: 18.0,
            arrow: "#ff8c1a",
            arrowWidth: 8.0
        },
        twrTPT: {
            displayName: "Exit TSS junction",
            fill: "#57f2de",
            fillAlpha: 0.30,
            outline: "#b86bff",
            outlineAlpha: 0.90,
            outlineWidth: 2.5,
            dashed: true,
            dashLength: 20.0,
            arrow: "#b86bff",
            arrowWidth: 7.0,
            twoWay: true
        },
        tssBND: {
            displayName: "Exit TSS boundary",
            line: "#b86bff",
            lineAlpha: 0.92,
            lineWidth: 4.0,
            dashed: true,
            dashLength: 22.0
        },
        tseLNE: {
            displayName: "Exit TSS separation line",
            line: "#ff4fd4",
            lineAlpha: 0.98,
            lineWidth: 4.5,
            dashed: true,
            dashLength: 16.0
        }
    };
    var YEONGIL_EXIT_TSS_SOURCE_NORTH_MIN_LAT = 36.06;

    function isYeongilExitTssGroundMode() {
        return YEONGIL_EXIT_TSS_RENDER_MODE === "ground";
    }

    function getYeongilExitTssComponentHeight(componentKey) {
        if (isYeongilExitTssGroundMode()) {
            return 0.0;
        }
        if (YEONGIL_EXIT_TSS_HEIGHT && YEONGIL_EXIT_TSS_HEIGHT[componentKey] != null) {
            return YEONGIL_EXIT_TSS_HEIGHT[componentKey];
        }
        return YEONGIL_EXIT_TSS_HEIGHT.fill;
    }

    function buildYeongilExitTssCartesian3(lon, lat, componentKey) {
        if (isYeongilExitTssGroundMode()) {
            return Cesium.Cartesian3.fromDegrees(lon, lat);
        }
        return Cesium.Cartesian3.fromDegrees(lon, lat, getYeongilExitTssComponentHeight(componentKey));
    }

    function getYeongilExitTssLineStringHeightKey(layerName) {
        return layerName === "tssBND" ? "boundary" : "laneLine";
    }

    // 레이어 ON — 기존 TSS GeoJSON fetch → 변환 → 렌더
    function applyYeongilExitTssLayer(moveAfterLoad) {
        if (!viewer || !viewer.entities) {
            alert("viewer is not ready yet.");
            return;
        }
        if (yeongilExitTssLoading) {
            return;
        }

        removeYeongilExitTssLayer();
        yeongilExitTssLoading = true;
        updateYeongilExitTssUi();

        var requests = [];
        for (var i = 0; i < YEONGIL_EXIT_TSS_LAYER_ORDER.length; i++) {
            requests.push(fetchYeongilExitTssSourceGeoJson(YEONGIL_EXIT_TSS_LAYER_ORDER[i]));
        }

        Promise.all(requests)
            .then(function (layers) {
                var transform = buildYeongilExitTssTransform(computeYeongilExitTssSourceCentroid(layers));
                yeongilExitTssGeoJsonByLayer = {};
                yeongilExitTssBounds = null;
                for (var i = 0; i < layers.length; i++) {
                    var transformed = transformYeongilExitTssGeoJson(layers[i].geojson, transform);
                    yeongilExitTssGeoJsonByLayer[layers[i].layerName] = transformed;
                    addYeongilExitTssGeoJson(layers[i].layerName, transformed);
                }
                yeongilExitTssVisible = yeongilExitTssEntities.length > 0;
                yeongilExitTssLoading = false;
                updateYeongilExitTssUi();
                requestSceneRender();
                if (moveAfterLoad) {
                    moveToYeongilExitTss();
                }
            })
            .catch(function (e) {
                console.error("Yeongil exit TSS load failed", e);
                clearYeongilExitTssEntities();
                yeongilExitTssVisible = false;
                yeongilExitTssLoading = false;
                updateYeongilExitTssUi();
                alert("Yeongil exit TSS GeoJSON load failed.");
            });
    }

    // 원본은 기존 포항 TSS와 동일 데이터 사용 (POHANG_TSS_BASE_URL)
    function fetchYeongilExitTssSourceGeoJson(layerName) {
        var join = POHANG_TSS_BASE_URL.indexOf("?") >= 0 ? "&" : "?";
        var url = POHANG_TSS_BASE_URL + layerName + ".geojson" + join + "_cb=" + Date.now();
        return fetch(url, { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error(layerName + " HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (geojson) {
                return { layerName: layerName, geojson: geojson };
            });
    }

    function removeYeongilExitTssLayer() {
        clearYeongilExitTssEntities();
        yeongilExitTssVisible = false;
        yeongilExitTssLoading = false;
        updateYeongilExitTssUi();
        requestSceneRender();
    }

    function clearYeongilExitTssEntities() {
        if (viewer && viewer.entities) {
            for (var i = 0; i < yeongilExitTssEntities.length; i++) {
                try {
                    viewer.entities.remove(yeongilExitTssEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        yeongilExitTssEntities = [];
    }

    /* ====================== 복제 변환 (좌우반전 + 축소 + 이동) ====================== */

    // 원본 모든 좌표의 평균점 (변환 기준 중심)
    function computeYeongilExitTssSourceCentroid(layers) {
        var points = [];
        for (var i = 0; i < layers.length; i++) {
            var features = (layers[i].geojson && layers[i].geojson.features) || [];
            for (var j = 0; j < features.length; j++) {
                if (features[j].geometry && isYeongilExitTssNorthernFeature(features[j])) {
                    collectYeongilExitTssCoordinates(features[j].geometry.coordinates, points);
                }
            }
        }
        if (!points.length) {
            return { lon: YEONGIL_EXIT_TSS_CENTER.lon, lat: YEONGIL_EXIT_TSS_CENTER.lat };
        }
        var lonSum = 0.0;
        var latSum = 0.0;
        for (var k = 0; k < points.length; k++) {
            lonSum += Number(points[k][0]);
            latSum += Number(points[k][1]);
        }
        return { lon: lonSum / points.length, lat: latSum / points.length };
    }

    function buildYeongilExitTssTransform(sourceCentroid) {
        return {
            srcLon: sourceCentroid.lon,
            srcLat: sourceCentroid.lat,
            dstLon: YEONGIL_EXIT_TSS_CENTER.lon,
            dstLat: YEONGIL_EXIT_TSS_CENTER.lat,
            mirror: YEONGIL_EXIT_TSS_MIRROR === true,
            scale: YEONGIL_EXIT_TSS_SCALE || 1.0,
            rotationRad: Cesium.Math.toRadians(YEONGIL_EXIT_TSS_ROTATION_DEG || 0.0)
        };
    }

    // 원본 lon/lat → 로컬 미터 → 미러/스케일/회전 → 새 중심 기준 lon/lat
    function transformYeongilExitTssLonLat(lon, lat, t) {
        var metersPerDegLat = 110540.0;
        var srcMetersPerDegLon = 111320.0 * Math.cos(Cesium.Math.toRadians(t.srcLat));
        var east = (lon - t.srcLon) * srcMetersPerDegLon;
        var north = (lat - t.srcLat) * metersPerDegLat;
        if (t.mirror) {
            east = -east;
        }
        east *= t.scale;
        north *= t.scale;
        var cos = Math.cos(t.rotationRad);
        var sin = Math.sin(t.rotationRad);
        var rotEast = east * cos + north * sin;
        var rotNorth = -east * sin + north * cos;
        var dstMetersPerDegLon = 111320.0 * Math.cos(Cesium.Math.toRadians(t.dstLat));
        return {
            lon: t.dstLon + rotEast / dstMetersPerDegLon,
            lat: t.dstLat + rotNorth / metersPerDegLat
        };
    }

    // ORIENT(방위) 변환 — 미러 시 (360 - θ), 회전량 가산
    function transformYeongilExitTssBearing(orient, t) {
        var bearing = orient;
        if (t.mirror) {
            bearing = 360.0 - bearing;
        }
        bearing += Cesium.Math.toDegrees(t.rotationRad);
        bearing = bearing % 360.0;
        return bearing < 0.0 ? bearing + 360.0 : bearing;
    }

    function transformYeongilExitTssGeoJson(geojson, t) {
        var out = { type: "FeatureCollection", features: [] };
        var features = (geojson && geojson.features) || [];
        for (var i = 0; i < features.length; i++) {
            var feature = features[i];
            if (!feature || !feature.geometry) {
                continue;
            }
            if (!isYeongilExitTssNorthernFeature(feature)) {
                continue;
            }
            var props = {};
            if (feature.properties) {
                for (var key in feature.properties) {
                    if (feature.properties.hasOwnProperty(key)) {
                        props[key] = feature.properties[key];
                    }
                }
            }
            if (typeof props.ORIENT === "number") {
                props.ORIENT = transformYeongilExitTssBearing(props.ORIENT, t);
            }
            out.features.push({
                type: "Feature",
                properties: props,
                geometry: {
                    type: feature.geometry.type,
                    coordinates: transformYeongilExitTssCoordinates(feature.geometry.coordinates, t)
                }
            });
        }
        return out;
    }

    function isYeongilExitTssNorthernFeature(feature) {
        if (!feature || !feature.geometry) {
            return false;
        }
        var center = computeYeongilExitTssGeometryCenter(feature.geometry);
        return !!center && center.lat >= YEONGIL_EXIT_TSS_SOURCE_NORTH_MIN_LAT;
    }

    function transformYeongilExitTssCoordinates(coords, t) {
        if (!coords) {
            return coords;
        }
        if (typeof coords[0] === "number") {
            var p = transformYeongilExitTssLonLat(Number(coords[0]), Number(coords[1]), t);
            return [p.lon, p.lat];
        }
        var out = [];
        for (var i = 0; i < coords.length; i++) {
            out.push(transformYeongilExitTssCoordinates(coords[i], t));
        }
        return out;
    }

    /* ====================== 렌더 (pohang-tss.js 패턴) ====================== */

    function addYeongilExitTssGeoJson(layerName, geojson) {
        if (!geojson || !geojson.features) {
            return;
        }
        for (var i = 0; i < geojson.features.length; i++) {
            addYeongilExitTssFeature(layerName, geojson.features[i], i);
        }
    }

    function addYeongilExitTssFeature(layerName, feature, index) {
        if (!feature || !feature.geometry) {
            return;
        }
        var type = feature.geometry.type;
        var coords = feature.geometry.coordinates;
        if (!coords) {
            return;
        }
        if (type === "LineString") {
            addYeongilExitTssLineString(layerName, coords, feature.properties || {}, index);
        } else if (type === "MultiLineString") {
            for (var i = 0; i < coords.length; i++) {
                addYeongilExitTssLineString(layerName, coords[i], feature.properties || {}, index);
            }
        } else if (type === "Polygon") {
            addYeongilExitTssPolygon(layerName, coords, feature.properties || {}, index);
        } else if (type === "MultiPolygon") {
            for (var j = 0; j < coords.length; j++) {
                addYeongilExitTssPolygon(layerName, coords[j], feature.properties || {}, index);
            }
        }
    }

    function addYeongilExitTssLineString(layerName, coords, props, index) {
        var heightKey = getYeongilExitTssLineStringHeightKey(layerName);
        var positions = buildYeongilExitTssCartesianPositions(coords, heightKey);
        if (positions.length < 2) {
            return;
        }
        var style = YEONGIL_EXIT_TSS_LAYER_STYLE[layerName] || {};
        var color = parseCesiumColor(style.line || style.outline || "#ff4fd4", "#ff4fd4")
            .withAlpha(style.lineAlpha || style.outlineAlpha || 0.95);
        var entity = viewer.entities.add({
            name: buildYeongilExitTssEntityName(layerName, props, index),
            polyline: {
                positions: positions,
                width: style.lineWidth || style.outlineWidth || 3.0,
                clampToGround: isYeongilExitTssGroundMode(),
                material: buildYeongilExitTssPolylineMaterial(color, style.dashed, style.dashLength || 18.0)
            }
        });
        yeongilExitTssEntities.push(entity);
    }

    function addYeongilExitTssPolygon(layerName, rings, props, index) {
        var style = YEONGIL_EXIT_TSS_LAYER_STYLE[layerName] || {};
        var hierarchy = buildYeongilExitTssPolygonHierarchy(rings, "fill");
        if (!hierarchy) {
            return;
        }
        var fillColor = parseCesiumColor(style.fill || "#ffb347", "#ffb347").withAlpha(style.fillAlpha || 0.28);
        var polygonOptions = {
            hierarchy: hierarchy,
            material: fillColor,
            outline: false
        };
        if (isYeongilExitTssGroundMode()) {
            polygonOptions.height = 0.0;
            polygonOptions.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
        } else {
            polygonOptions.height = getYeongilExitTssComponentHeight("fill");
        }
        var polygon = viewer.entities.add({
            name: buildYeongilExitTssEntityName(layerName, props, index),
            polygon: polygonOptions
        });
        yeongilExitTssEntities.push(polygon);

        for (var i = 0; i < rings.length; i++) {
            addYeongilExitTssPolygonRingOutline(layerName, rings[i], props, index);
        }

        var center = computeYeongilExitTssGeometryCenter({ type: "Polygon", coordinates: rings });
        if (center && typeof props.ORIENT === "number") {
            var twoWayArrow = style.twoWay || Number(props.TRAFIC) === 4;
            var oneWayOrient = twoWayArrow ? props.ORIENT : props.ORIENT + 180.0;
            var oneWayLengthScale = twoWayArrow ? 1.0 : 0.90;
            addYeongilExitTssDirectionArrow(center, oneWayOrient, style, layerName + " orientation", oneWayLengthScale);
            if (twoWayArrow) {
                addYeongilExitTssDirectionArrow(center, props.ORIENT + 180.0, style, layerName + " opposite orientation", 1.0);
            }
        }
        if (center && (props.NINFOM || props.INFORM)) {
            addYeongilExitTssLabel(center, props.NINFOM || props.INFORM, style);
        }
    }

    function addYeongilExitTssPolygonRingOutline(layerName, ring, props, index) {
        var style = YEONGIL_EXIT_TSS_LAYER_STYLE[layerName] || {};
        var positions = buildYeongilExitTssCartesianPositions(ring, "outline");
        if (positions.length < 2) {
            return;
        }
        var color = parseCesiumColor(style.outline || "#ff8c1a", "#ff8c1a").withAlpha(style.outlineAlpha || 0.95);
        var outline = viewer.entities.add({
            name: buildYeongilExitTssEntityName(layerName, props, index) + " outline",
            polyline: {
                positions: positions,
                width: style.outlineWidth || 2.5,
                clampToGround: isYeongilExitTssGroundMode(),
                material: buildYeongilExitTssPolylineMaterial(color, style.dashed, style.dashLength || 18.0)
            }
        });
        yeongilExitTssEntities.push(outline);
    }

    function addYeongilExitTssDirectionArrow(center, orientDegrees, style, name, lengthScale) {
        if (!center || !isFinite(orientDegrees)) {
            return;
        }
        var arrowScale = YEONGIL_EXIT_TSS_SCALE || 1.0;
        var halfLength = YEONGIL_EXIT_TSS_ARROW_LENGTH_METERS * arrowScale * (lengthScale || 1.0) * 0.5;
        var from = computeYeongilExitTssDestination(center.lon, center.lat, orientDegrees + 180.0, halfLength);
        var to = computeYeongilExitTssDestination(center.lon, center.lat, orientDegrees, halfLength);
        var color = parseCesiumColor(style.arrow || style.outline || "#ff8c1a", "#ff8c1a").withAlpha(0.95);
        var material = Cesium.PolylineArrowMaterialProperty
            ? new Cesium.PolylineArrowMaterialProperty(color)
            : color;
        var arrow = viewer.entities.add({
            name: name,
            polyline: {
                positions: [
                    buildYeongilExitTssCartesian3(from.lon, from.lat, "arrow"),
                    buildYeongilExitTssCartesian3(to.lon, to.lat, "arrow")
                ],
                width: style.arrowWidth || 7.0,
                clampToGround: isYeongilExitTssGroundMode(),
                material: material
            }
        });
        yeongilExitTssEntities.push(arrow);
        expandYeongilExitTssBounds(from.lon, from.lat);
        expandYeongilExitTssBounds(to.lon, to.lat);
    }

    function addYeongilExitTssLabel(center, text, style) {
        var labelColor = parseCesiumColor(style.outline || style.arrow || "#b86bff", "#b86bff");
        var labelEntity = {
            name: "Yeongil exit TSS label",
            position: buildYeongilExitTssCartesian3(center.lon, center.lat, "label"),
            label: {
                text: text,
                font: "13px sans-serif",
                fillColor: labelColor,
                outlineColor: Cesium.Color.fromCssColorString("#071624"),
                outlineWidth: 3,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                pixelOffset: new Cesium.Cartesian2(0, -18),
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 85000.0)
            }
        };
        if (isYeongilExitTssGroundMode()) {
            labelEntity.position = Cesium.Cartesian3.fromDegrees(center.lon, center.lat);
            labelEntity.label.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
        }
        var label = viewer.entities.add(labelEntity);
        yeongilExitTssEntities.push(label);
    }

    function buildYeongilExitTssPolylineMaterial(color, dashed, dashLength) {
        if (dashed && Cesium.PolylineDashMaterialProperty) {
            return new Cesium.PolylineDashMaterialProperty({
                color: color,
                dashLength: dashLength || 18.0
            });
        }
        return color;
    }

    function buildYeongilExitTssPolygonHierarchy(rings, componentKey) {
        if (!rings || !rings.length) {
            return null;
        }
        var outer = buildYeongilExitTssCartesianPositions(rings[0], componentKey);
        if (outer.length < 3) {
            return null;
        }
        var holes = [];
        for (var i = 1; i < rings.length; i++) {
            var hole = buildYeongilExitTssCartesianPositions(rings[i], componentKey);
            if (hole.length >= 3) {
                holes.push(new Cesium.PolygonHierarchy(hole));
            }
        }
        return new Cesium.PolygonHierarchy(outer, holes);
    }

    function buildYeongilExitTssCartesianPositions(coords, componentKey) {
        var out = [];
        if (!coords) {
            return out;
        }
        for (var i = 0; i < coords.length; i++) {
            var lon = Number(coords[i][0]);
            var lat = Number(coords[i][1]);
            if (isNaN(lon) || isNaN(lat)) {
                continue;
            }
            expandYeongilExitTssBounds(lon, lat);
            out.push(buildYeongilExitTssCartesian3(lon, lat, componentKey));
        }
        return out;
    }

    function computeYeongilExitTssGeometryCenter(geometry) {
        var points = [];
        collectYeongilExitTssCoordinates(geometry.coordinates, points);
        if (!points.length) {
            return null;
        }
        var lonSum = 0.0;
        var latSum = 0.0;
        for (var i = 0; i < points.length; i++) {
            lonSum += Number(points[i][0]);
            latSum += Number(points[i][1]);
        }
        return {
            lon: lonSum / points.length,
            lat: latSum / points.length
        };
    }

    function collectYeongilExitTssCoordinates(value, out) {
        if (!value) {
            return;
        }
        if (typeof value[0] === "number" && typeof value[1] === "number") {
            out.push(value);
            return;
        }
        for (var i = 0; i < value.length; i++) {
            collectYeongilExitTssCoordinates(value[i], out);
        }
    }

    function expandYeongilExitTssBounds(lon, lat) {
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        if (!yeongilExitTssBounds) {
            yeongilExitTssBounds = { west: lon, south: lat, east: lon, north: lat };
            return;
        }
        yeongilExitTssBounds.west = Math.min(yeongilExitTssBounds.west, lon);
        yeongilExitTssBounds.south = Math.min(yeongilExitTssBounds.south, lat);
        yeongilExitTssBounds.east = Math.max(yeongilExitTssBounds.east, lon);
        yeongilExitTssBounds.north = Math.max(yeongilExitTssBounds.north, lat);
    }

    function computeYeongilExitTssDestination(lon, lat, bearingDegrees, distanceMeters) {
        if (typeof computeDestinationLonLat === "function") {
            return computeDestinationLonLat(lon, lat, bearingDegrees, distanceMeters);
        }
        var radius = 6371008.8;
        var angularDistance = distanceMeters / radius;
        var bearing = Cesium.Math.toRadians(bearingDegrees);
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
            lon: normalizeLongitudeDegrees(Cesium.Math.toDegrees(lon2)),
            lat: Cesium.Math.toDegrees(lat2)
        };
    }

    function buildYeongilExitTssEntityName(layerName, props, index) {
        var style = YEONGIL_EXIT_TSS_LAYER_STYLE[layerName] || {};
        var suffix = props && props.INFORM ? " " + props.INFORM : " " + index;
        return (style.displayName || layerName) + suffix;
    }

    function moveToYeongilExitTss() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!yeongilExitTssVisible && !yeongilExitTssLoading) {
            applyYeongilExitTssLayer(true);
            return;
        }

        var lon = YEONGIL_EXIT_TSS_FOCUS.lon;
        var lat = YEONGIL_EXIT_TSS_FOCUS.lat;
        var height = YEONGIL_EXIT_TSS_FOCUS.height;
        if (yeongilExitTssBounds) {
            lon = (yeongilExitTssBounds.west + yeongilExitTssBounds.east) / 2.0;
            lat = (yeongilExitTssBounds.south + yeongilExitTssBounds.north) / 2.0;
            var lonSpan = Math.max(0.008, yeongilExitTssBounds.east - yeongilExitTssBounds.west);
            var latSpan = Math.max(0.008, yeongilExitTssBounds.north - yeongilExitTssBounds.south);
            height = Math.max(8000.0, Math.max(lonSpan, latSpan) * 250000.0);
        }
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
            orientation: {
                heading: Cesium.Math.toRadians(0.0),
                pitch: Cesium.Math.toRadians(-72.0),
                roll: 0.0
            },
            duration: 1.2
        });
    }

    function updateYeongilExitTssUi() {
        setButtonActive("yeongilExitTssOnButton", yeongilExitTssVisible || yeongilExitTssLoading);
        setButtonActive("yeongilExitTssOffButton", !yeongilExitTssVisible && !yeongilExitTssLoading);
        setElementDisabled("yeongilExitTssMoveButton", !yeongilExitTssVisible && !yeongilExitTssLoading);
    }
/**************************************************************************
 * YEONGIL EXIT TSS LAYER END
 **************************************************************************/
