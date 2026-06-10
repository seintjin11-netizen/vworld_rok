/**************************************************************************
 * POHANG TSS LAYER START
 * - Draws Yeongilman traffic separation scheme data exported from S-57.
 * - tssLPT/twrTPT polygons are filled route areas.
 * - tssBND/tseLNE LineStrings are emphasized dashed boundary/separation lines.
 * - ORIENT/TRAFIC attributes are visualized as non-operational direction arrows.
 * - Elevated overlay mode keeps all components at low, tightly layered heights.
 **************************************************************************/
    var POHANG_TSS_LAYER_ORDER = ["twrTPT", "tssLPT", "tssBND", "tseLNE"];
    var POHANG_TSS_LAYER_STYLE = {
        tssLPT: {
            displayName: "Traffic separation scheme lane part",
            fill: "#3fd7ff",
            fillAlpha: 0.36,
            outline: "#2b78ff",
            outlineAlpha: 0.95,
            outlineWidth: 3.0,
            dashed: true,
            dashLength: 18.0,
            arrow: "#2b78ff",
            arrowWidth: 8.0
        },
        twrTPT: {
            displayName: "Two-way route part",
            fill: "#57f2de",
            fillAlpha: 0.30,
            outline: "#ff4fd4",
            outlineAlpha: 0.90,
            outlineWidth: 2.5,
            dashed: true,
            dashLength: 20.0,
            arrow: "#ff4fd4",
            arrowWidth: 7.0,
            twoWay: true
        },
        tssBND: {
            displayName: "Traffic separation scheme boundary",
            line: "#ff4fd4",
            lineAlpha: 0.94,
            lineWidth: 4.0,
            dashed: true,
            dashLength: 22.0
        },
        tseLNE: {
            displayName: "Traffic separation line",
            line: "#ff2dca",
            lineAlpha: 0.98,
            lineWidth: 4.5,
            dashed: true,
            dashLength: 16.0
        }
    };

    function isPohangTssGroundMode() {
        return POHANG_TSS_RENDER_MODE === "ground";
    }

    function getPohangTssComponentHeight(componentKey) {
        if (isPohangTssGroundMode()) {
            return 0.0;
        }
        if (POHANG_TSS_HEIGHT && POHANG_TSS_HEIGHT[componentKey] != null) {
            return POHANG_TSS_HEIGHT[componentKey];
        }
        return POHANG_TSS_ENTITY_HEIGHT;
    }

    function buildPohangTssCartesian3(lon, lat, componentKey) {
        if (isPohangTssGroundMode()) {
            return Cesium.Cartesian3.fromDegrees(lon, lat);
        }
        return Cesium.Cartesian3.fromDegrees(lon, lat, getPohangTssComponentHeight(componentKey));
    }

    function getPohangTssLineStringHeightKey(layerName) {
        return layerName === "tssBND" ? "boundary" : "laneLine";
    }

    function applyPohangTssLayer(moveAfterLoad) {
        if (!viewer || !viewer.entities) {
            alert("viewer is not ready yet.");
            return;
        }
        if (pohangTssLoading) {
            return;
        }

        removePohangTssLayer();
        pohangTssLoading = true;
        updatePohangTssUi();

        var requests = [];
        for (var i = 0; i < POHANG_TSS_LAYER_ORDER.length; i++) {
            requests.push(fetchPohangTssGeoJson(POHANG_TSS_LAYER_ORDER[i]));
        }

        Promise.all(requests)
            .then(function (layers) {
                pohangTssGeoJsonByLayer = {};
                pohangTssBounds = null;
                for (var i = 0; i < layers.length; i++) {
                    pohangTssGeoJsonByLayer[layers[i].layerName] = layers[i].geojson;
                    addPohangTssGeoJson(layers[i].layerName, layers[i].geojson);
                }
                pohangTssVisible = pohangTssEntities.length > 0;
                pohangTssLoading = false;
                updatePohangTssUi();
                requestSceneRender();
                if (moveAfterLoad) {
                    moveToPohangTss();
                }
            })
            .catch(function (e) {
                console.error("Pohang TSS load failed", e);
                clearPohangTssEntities();
                pohangTssVisible = false;
                pohangTssLoading = false;
                updatePohangTssUi();
                alert("Pohang TSS GeoJSON load failed. Check /api/pohang/tss/debug.");
            });
    }

    function fetchPohangTssGeoJson(layerName) {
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

    function removePohangTssLayer() {
        clearPohangTssEntities();
        pohangTssVisible = false;
        pohangTssLoading = false;
        updatePohangTssUi();
        requestSceneRender();
    }

    function clearPohangTssEntities() {
        if (viewer && viewer.entities) {
            for (var i = 0; i < pohangTssEntities.length; i++) {
                try {
                    viewer.entities.remove(pohangTssEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        pohangTssEntities = [];
    }

    function addPohangTssGeoJson(layerName, geojson) {
        if (!geojson || !geojson.features) {
            return;
        }
        for (var i = 0; i < geojson.features.length; i++) {
            addPohangTssFeature(layerName, geojson.features[i], i);
        }
    }

    function addPohangTssFeature(layerName, feature, index) {
        if (!feature || !feature.geometry) {
            return;
        }
        var type = feature.geometry.type;
        var coords = feature.geometry.coordinates;
        if (!coords) {
            return;
        }
        if (type === "LineString") {
            addPohangTssLineString(layerName, coords, feature.properties || {}, index);
        } else if (type === "MultiLineString") {
            for (var i = 0; i < coords.length; i++) {
                addPohangTssLineString(layerName, coords[i], feature.properties || {}, index);
            }
        } else if (type === "Polygon") {
            addPohangTssPolygon(layerName, coords, feature.properties || {}, index);
        } else if (type === "MultiPolygon") {
            for (var j = 0; j < coords.length; j++) {
                addPohangTssPolygon(layerName, coords[j], feature.properties || {}, index);
            }
        }
    }

    function addPohangTssLineString(layerName, coords, props, index) {
        var heightKey = getPohangTssLineStringHeightKey(layerName);
        var positions = buildPohangCartesianPositions(coords, heightKey);
        if (positions.length < 2) {
            return;
        }
        var style = POHANG_TSS_LAYER_STYLE[layerName] || {};
        var color = parseCesiumColor(style.line || style.outline || "#ff4fd4", "#ff4fd4")
            .withAlpha(style.lineAlpha || style.outlineAlpha || 0.95);
        var entity = viewer.entities.add({
            name: buildPohangTssEntityName(layerName, props, index),
            polyline: {
                positions: positions,
                width: style.lineWidth || style.outlineWidth || 3.0,
                clampToGround: isPohangTssGroundMode(),
                material: buildPohangTssPolylineMaterial(color, style.dashed, style.dashLength || 18.0)
            }
        });
        pohangTssEntities.push(entity);
    }

    function addPohangTssPolygon(layerName, rings, props, index) {
        var style = POHANG_TSS_LAYER_STYLE[layerName] || {};
        var hierarchy = buildPohangPolygonHierarchy(rings, "fill");
        if (!hierarchy) {
            return;
        }
        var fillColor = parseCesiumColor(style.fill || "#3fd7ff", "#3fd7ff").withAlpha(style.fillAlpha || 0.28);
        var polygonOptions = {
            hierarchy: hierarchy,
            material: fillColor,
            outline: false
        };
        if (isPohangTssGroundMode()) {
            polygonOptions.height = 0.0;
            polygonOptions.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
        } else {
            polygonOptions.height = getPohangTssComponentHeight("fill");
        }
        var polygon = viewer.entities.add({
            name: buildPohangTssEntityName(layerName, props, index),
            polygon: polygonOptions
        });
        pohangTssEntities.push(polygon);

        for (var i = 0; i < rings.length; i++) {
            addPohangTssPolygonRingOutline(layerName, rings[i], props, index);
        }

        var center = computePohangGeometryCenter({ type: "Polygon", coordinates: rings });
        if (center && typeof props.ORIENT === "number") {
            var twoWayArrow = style.twoWay || Number(props.TRAFIC) === 4;
            addPohangTssDirectionArrow(center, props.ORIENT, style, layerName + " orientation", twoWayArrow ? 1.0 : (2.0 / 3.0));
            if (twoWayArrow) {
                addPohangTssDirectionArrow(center, props.ORIENT + 180.0, style, layerName + " opposite orientation", 1.0);
            }
        }
        if (center && props.INFORM) {
            addPohangTssLabel(center, String(props.INFORM), style);
        }
    }

    function addPohangTssPolygonRingOutline(layerName, ring, props, index) {
        var style = POHANG_TSS_LAYER_STYLE[layerName] || {};
        var positions = buildPohangCartesianPositions(ring, "outline");
        if (positions.length < 2) {
            return;
        }
        var color = parseCesiumColor(style.outline || "#2b78ff", "#2b78ff").withAlpha(style.outlineAlpha || 0.95);
        var outline = viewer.entities.add({
            name: buildPohangTssEntityName(layerName, props, index) + " outline",
            polyline: {
                positions: positions,
                width: style.outlineWidth || 2.5,
                clampToGround: isPohangTssGroundMode(),
                material: buildPohangTssPolylineMaterial(color, style.dashed, style.dashLength || 18.0)
            }
        });
        pohangTssEntities.push(outline);
    }

    function addPohangTssDirectionArrow(center, orientDegrees, style, name, lengthScale) {
        if (!center || !isFinite(orientDegrees)) {
            return;
        }
        var halfLength = POHANG_TSS_ARROW_LENGTH_METERS * (lengthScale || 1.0) * 0.5;
        var from = computePohangDestinationLonLat(center.lon, center.lat, orientDegrees + 180.0, halfLength);
        var to = computePohangDestinationLonLat(center.lon, center.lat, orientDegrees, halfLength);
        var color = parseCesiumColor(style.arrow || style.outline || "#2b78ff", "#2b78ff").withAlpha(0.95);
        var material = Cesium.PolylineArrowMaterialProperty
            ? new Cesium.PolylineArrowMaterialProperty(color)
            : color;
        var arrow = viewer.entities.add({
            name: name,
            polyline: {
                positions: [
                    buildPohangTssCartesian3(from.lon, from.lat, "arrow"),
                    buildPohangTssCartesian3(to.lon, to.lat, "arrow")
                ],
                width: style.arrowWidth || 7.0,
                clampToGround: isPohangTssGroundMode(),
                material: material
            }
        });
        pohangTssEntities.push(arrow);
        expandPohangTssBounds(from.lon, from.lat);
        expandPohangTssBounds(to.lon, to.lat);
    }

    function addPohangTssLabel(center, text, style) {
        var labelColor = parseCesiumColor(style.outline || style.arrow || "#ff4fd4", "#ff4fd4");
        var labelEntity = {
            name: "Pohang TSS label",
            position: buildPohangTssCartesian3(center.lon, center.lat, "label"),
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
        if (isPohangTssGroundMode()) {
            labelEntity.position = Cesium.Cartesian3.fromDegrees(center.lon, center.lat);
            labelEntity.label.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
        }
        var label = viewer.entities.add(labelEntity);
        pohangTssEntities.push(label);
    }

    function buildPohangTssPolylineMaterial(color, dashed, dashLength) {
        if (dashed && Cesium.PolylineDashMaterialProperty) {
            return new Cesium.PolylineDashMaterialProperty({
                color: color,
                dashLength: dashLength || 18.0
            });
        }
        return color;
    }

    function buildPohangPolygonHierarchy(rings, componentKey) {
        if (!rings || !rings.length) {
            return null;
        }
        var outer = buildPohangCartesianPositions(rings[0], componentKey);
        if (outer.length < 3) {
            return null;
        }
        var holes = [];
        for (var i = 1; i < rings.length; i++) {
            var hole = buildPohangCartesianPositions(rings[i], componentKey);
            if (hole.length >= 3) {
                holes.push(new Cesium.PolygonHierarchy(hole));
            }
        }
        return new Cesium.PolygonHierarchy(outer, holes);
    }

    function buildPohangCartesianPositions(coords, componentKey) {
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
            expandPohangTssBounds(lon, lat);
            out.push(buildPohangTssCartesian3(lon, lat, componentKey));
        }
        return out;
    }

    function computePohangGeometryCenter(geometry) {
        var points = [];
        collectPohangCoordinates(geometry.coordinates, points);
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

    function collectPohangCoordinates(value, out) {
        if (!value) {
            return;
        }
        if (typeof value[0] === "number" && typeof value[1] === "number") {
            out.push(value);
            return;
        }
        for (var i = 0; i < value.length; i++) {
            collectPohangCoordinates(value[i], out);
        }
    }

    function expandPohangTssBounds(lon, lat) {
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        if (!pohangTssBounds) {
            pohangTssBounds = { west: lon, south: lat, east: lon, north: lat };
            return;
        }
        pohangTssBounds.west = Math.min(pohangTssBounds.west, lon);
        pohangTssBounds.south = Math.min(pohangTssBounds.south, lat);
        pohangTssBounds.east = Math.max(pohangTssBounds.east, lon);
        pohangTssBounds.north = Math.max(pohangTssBounds.north, lat);
    }

    function computePohangDestinationLonLat(lon, lat, bearingDegrees, distanceMeters) {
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

    function buildPohangTssEntityName(layerName, props, index) {
        var style = POHANG_TSS_LAYER_STYLE[layerName] || {};
        var suffix = props && props.RCID ? " RCID " + props.RCID : " " + index;
        return (style.displayName || layerName) + suffix;
    }

    function moveToPohangTss() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!pohangTssVisible && !pohangTssLoading) {
            applyPohangTssLayer(true);
            return;
        }

        var lon = POHANG_TSS_FOCUS.lon;
        var lat = POHANG_TSS_FOCUS.lat;
        var height = POHANG_TSS_FOCUS.height;
        if (pohangTssBounds) {
            lon = (pohangTssBounds.west + pohangTssBounds.east) / 2.0;
            lat = (pohangTssBounds.south + pohangTssBounds.north) / 2.0;
            var lonSpan = Math.max(0.01, pohangTssBounds.east - pohangTssBounds.west);
            var latSpan = Math.max(0.01, pohangTssBounds.north - pohangTssBounds.south);
            height = Math.max(9000.0, Math.max(lonSpan, latSpan) * 250000.0);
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

    function checkPohangTssDebug() {
        fetch(POHANG_TSS_DEBUG_URL, { cache: "no-store" })
            .then(function (res) { return res.json(); })
            .then(function (json) {
                console.log("Pohang TSS debug:", json);
                alert("Pohang TSS dataDir=" + json.dataDir
                    + "\nlayers=" + (json.layers || []).join(", ")
                    + "\nrenderMode=" + POHANG_TSS_RENDER_MODE
                    + "\nvisible=" + pohangTssVisible
                    + "\nentities=" + pohangTssEntities.length);
            })
            .catch(function (e) {
                console.error(e);
                alert("Pohang TSS debug failed: " + POHANG_TSS_DEBUG_URL);
            });
    }

    function updatePohangTssUi() {
        setButtonActive("pohangTssOnButton", pohangTssVisible || pohangTssLoading);
        setButtonActive("pohangTssOffButton", !pohangTssVisible && !pohangTssLoading);
        setElementDisabled("pohangTssMoveButton", !pohangTssVisible && !pohangTssLoading);
        setElementDisabled("pohangTssDebugButton", pohangTssLoading);
    }
/**************************************************************************
 * POHANG TSS LAYER END
 **************************************************************************/
