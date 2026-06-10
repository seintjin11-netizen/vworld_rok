/**************************************************************************
 * YEONGIL SIMPLE ROUTE LAYER FACTORY START
 * - Shared renderer for short Yeongilman scenario guide routes.
 * - Each route keeps its own entities, GeoJSON cache, UI controls, and bounds.
 **************************************************************************/
    function createYeongilSimpleRouteLayer(config) {
        var routeEntities = [];
        var corridorEntities = [];
        var routeGeoJson = null;
        var routeBounds = null;
        var routeVisible = false;
        var routeLoading = false;

        function getConfigValue(key, fallback) {
            return config && config[key] != null ? config[key] : fallback;
        }

        function getRouteHeight(key, fallback) {
            return config && config.heights && config.heights[key] != null ? config.heights[key] : fallback;
        }

        function getRouteUrl() {
            if (config.url) {
                return config.url;
            }
            if (config.urlConfigKey && VWORLD_APP_CONFIG) {
                return VWORLD_APP_CONFIG[config.urlConfigKey];
            }
            return "";
        }

        function readCorridorSettings() {
            var defaultLeftNm = getConfigValue("defaultLeftNm", 0.12);
            var defaultRightNm = getConfigValue("defaultRightNm", 0.12);
            var defaultColor = getConfigValue("defaultColor", "#f0c33c");
            var defaultAlpha = getConfigValue("defaultAlpha", 0.30);
            return {
                leftNm: readNonNegativeNumber(config.leftInputId, defaultLeftNm),
                rightNm: readNonNegativeNumber(config.rightInputId, defaultRightNm),
                color: parseCesiumColor(readCssColor(config.colorInputId, defaultColor), defaultColor),
                alpha: readClampedNumber(config.alphaInputId, defaultAlpha, 0.05, 0.75)
            };
        }

        function applyRoute(moveAfterLoad) {
            if (!viewer || !viewer.entities) {
                alert("viewer is not ready yet.");
                return;
            }
            if (routeLoading) {
                return;
            }

            removeRoute(false);
            routeLoading = true;
            updateUi();

            ensureRouteData(function () {
                rebuildRouteDisplay();
                routeLoading = false;
                updateUi();
                requestSceneRender();
                if (moveAfterLoad) {
                    moveToRoute();
                }
            });
        }

        function ensureRouteData(done) {
            if (routeGeoJson) {
                if (done) {
                    done();
                }
                return;
            }
            var routeUrl = getRouteUrl();
            if (!routeUrl) {
                routeLoading = false;
                updateUi();
                alert(getConfigValue("loadErrorMessage", "Route URL is not configured."));
                return;
            }
            var join = routeUrl.indexOf("?") >= 0 ? "&" : "?";
            var url = routeUrl + join + "_cb=" + Date.now();
            fetch(url, { cache: "no-store" })
                .then(function (res) {
                    if (!res.ok) {
                        throw new Error("HTTP " + res.status);
                    }
                    return res.json();
                })
                .then(function (geojson) {
                    routeGeoJson = geojson;
                    if (done) {
                        done();
                    }
                })
                .catch(function (e) {
                    console.error(getConfigValue("consoleErrorMessage", "Yeongil route load failed"), e);
                    clearRouteEntities();
                    routeVisible = false;
                    routeLoading = false;
                    updateUi();
                    alert(getConfigValue("loadErrorMessage", "Route GeoJSON load failed: ") + routeUrl);
                });
        }

        function removeRoute(requestRender) {
            clearRouteEntities();
            routeVisible = false;
            routeLoading = false;
            updateUi();
            if (requestRender !== false) {
                requestSceneRender();
            }
        }

        function clearRouteEntities() {
            if (viewer && viewer.entities) {
                var all = routeEntities.concat(corridorEntities);
                for (var i = 0; i < all.length; i++) {
                    try {
                        viewer.entities.remove(all[i]);
                    } catch (e) {
                        console.warn(e);
                    }
                }
            }
            routeEntities = [];
            corridorEntities = [];
            routeBounds = null;
        }

        function rebuildRouteDisplay() {
            if (!viewer || !viewer.entities || !routeGeoJson) {
                routeVisible = false;
                updateUi();
                return;
            }

            clearRouteEntities();
            var features = routeGeoJson.features || [];
            var settings = readCorridorSettings();
            for (var i = 0; i < features.length; i++) {
                addRouteFeature(features[i], settings);
                addCorridorForFeature(features[i], settings);
            }
            routeVisible = routeEntities.length > 0;
            updateUi();
            requestSceneRender();
        }

        function redrawFromInputs() {
            if (!routeVisible || !routeGeoJson || !viewer || !viewer.entities) {
                updateUi();
                requestSceneRender();
                return;
            }
            rebuildRouteDisplay();
        }

        function addRouteFeature(feature, settings) {
            if (!feature || !feature.geometry || feature.geometry.type !== "LineString") {
                return;
            }
            var coords = feature.geometry.coordinates || [];
            if (coords.length < 2) {
                return;
            }

            var props = feature.properties || {};
            var positions = [];
            for (var i = 0; i < coords.length; i++) {
                var lon = Number(coords[i][0]);
                var lat = Number(coords[i][1]);
                if (isNaN(lon) || isNaN(lat)) {
                    continue;
                }
                positions.push(Cesium.Cartesian3.fromDegrees(
                    lon,
                    lat,
                    getRouteHeight("centerline", 29.0)
                ));
                expandRouteBounds(lon, lat);
            }
            if (positions.length < 2) {
                return;
            }

            var color = settings && settings.color ? settings.color : parseCesiumColor(props.color, getConfigValue("defaultColor", "#f0c33c"));
            var routeName = props.display_name || props.route_name || getConfigValue("fallbackName", "Yeongil Guide Route");
            var routeLine = viewer.entities.add({
                name: routeName,
                polyline: {
                    positions: positions,
                    width: props.width || getConfigValue("centerlineWidth", 5),
                    clampToGround: false,
                    material: color.withAlpha(0.92),
                    arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
                }
            });
            routeEntities.push(routeLine);

            var waypointLabels = props.waypoint_labels || [];
            for (var j = 0; j < coords.length; j++) {
                addRouteWaypoint(coords[j], props, j, coords.length, color, waypointLabels[j]);
            }
            addRouteLabel(resolveRouteLabelCoordinate(coords, props), routeName, color);
        }

        function resolveRouteLabelCoordinate(coords, props) {
            var labelCoord = props && props.label_coordinate;
            if (labelCoord && labelCoord.length >= 2) {
                return labelCoord;
            }
            return coords[Math.floor(coords.length / 2)];
        }

        function addRouteWaypoint(coord, props, index, total, routeColor, labelText) {
            var lon = Number(coord[0]);
            var lat = Number(coord[1]);
            if (isNaN(lon) || isNaN(lat)) {
                return;
            }
            var isEndpoint = index === 0 || index === total - 1;
            var point = viewer.entities.add({
                name: (props.route_name || getConfigValue("fallbackName", "Yeongil Guide Route")) + " waypoint " + index,
                position: Cesium.Cartesian3.fromDegrees(lon, lat, getRouteHeight("waypoint", 32.0)),
                point: {
                    pixelSize: isEndpoint ? 10 : 7,
                    color: isEndpoint ? Cesium.Color.WHITE : routeColor,
                    outlineColor: routeColor,
                    outlineWidth: 2
                },
                label: labelText ? {
                    text: labelText,
                    font: "12px sans-serif",
                    fillColor: routeColor,
                    outlineColor: Cesium.Color.fromCssColorString("#071624"),
                    outlineWidth: 3,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    pixelOffset: new Cesium.Cartesian2(0, isEndpoint ? -22 : -16),
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 120000.0)
                } : undefined
            });
            routeEntities.push(point);
        }

        function addRouteLabel(coord, routeName, color) {
            var lon = Number(coord[0]);
            var lat = Number(coord[1]);
            if (isNaN(lon) || isNaN(lat)) {
                return;
            }
            var label = viewer.entities.add({
                name: routeName + " label",
                position: Cesium.Cartesian3.fromDegrees(lon, lat, getRouteHeight("label", 38.0)),
                label: {
                    text: routeName,
                    font: "15px sans-serif",
                    fillColor: color,
                    outlineColor: Cesium.Color.fromCssColorString("#071624"),
                    outlineWidth: 4,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    pixelOffset: new Cesium.Cartesian2(0, -24),
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 120000.0)
                }
            });
            routeEntities.push(label);
        }

        function addCorridorForFeature(feature, settings) {
            if (!feature || !feature.geometry || feature.geometry.type !== "LineString") {
                return;
            }
            var coords = feature.geometry.coordinates || [];
            if (coords.length < 2) {
                return;
            }

            var props = feature.properties || {};
            var routeSettings = settings || readCorridorSettings();
            var color = routeSettings.color || parseCesiumColor(props.color, getConfigValue("defaultColor", "#f0c33c"));
            var alpha = routeSettings.alpha;
            var leftMeters = routeSettings.leftNm * NAUTICAL_MILE_METERS;
            var rightMeters = routeSettings.rightNm * NAUTICAL_MILE_METERS;
            if ((leftMeters + rightMeters) <= 0) {
                return;
            }

            var routeName = props.display_name || props.route_name || getConfigValue("fallbackName", "Yeongil Guide Route");
            var sampledCenter = buildSampledRoutePoints(coords, getConfigValue("sampleStepMeters", 120.0));
            if (!sampledCenter || sampledCenter.length < 2) {
                return;
            }
            sampledCenter = smoothRoutePointsOnGlobe(sampledCenter, getConfigValue("smoothingIterations", 0));

            var fillBoundaryPair = buildRouteSegmentBoundaryPairPositions(
                sampledCenter,
                leftMeters,
                rightMeters,
                getRouteHeight("fill", 26.0)
            );
            var boundaryPair = buildRouteSegmentBoundaryPairPositions(
                sampledCenter,
                leftMeters,
                rightMeters,
                getRouteHeight("boundary", 28.0)
            );

            addCorridorFill(fillBoundaryPair, color, alpha, routeName);
            addCorridorBoundaryLine(boundaryPair.left, color, "left", alpha);
            addCorridorBoundaryLine(boundaryPair.right, color, "right", alpha);
        }

        function addCorridorFill(boundaryPair, color, alpha, routeName) {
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
                addCorridorFillRing(left, right, start, end, color, alpha, routeName, partIndex++);
                if (end >= maxIndex) {
                    break;
                }
            }
        }

        function addCorridorFillRing(left, right, start, end, color, alpha, routeName, partIndex) {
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
            corridorEntities.push(fill);
        }

        function addCorridorBoundaryLine(positions, color, side, alpha) {
            if (!positions || positions.length < 2) {
                return;
            }
            var edge = viewer.entities.add({
                name: getConfigValue("fallbackName", "Yeongil Guide Route") + " corridor " + side + " boundary",
                polyline: {
                    positions: positions,
                    width: 2,
                    clampToGround: false,
                    material: color.withAlpha(Math.min(0.95, alpha + 0.45)),
                    arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
                }
            });
            corridorEntities.push(edge);
        }

        function expandRouteBounds(lon, lat) {
            if (isNaN(lon) || isNaN(lat)) {
                return;
            }
            if (!routeBounds) {
                routeBounds = { west: lon, south: lat, east: lon, north: lat };
                return;
            }
            routeBounds.west = Math.min(routeBounds.west, lon);
            routeBounds.south = Math.min(routeBounds.south, lat);
            routeBounds.east = Math.max(routeBounds.east, lon);
            routeBounds.north = Math.max(routeBounds.north, lat);
        }

        function moveToRoute() {
            if (!viewer || !viewer.camera) {
                return;
            }
            if (!routeVisible && !routeLoading) {
                applyRoute(true);
                return;
            }

            var focus = config.focus || {};
            var lon = focus.lon || 129.45;
            var lat = focus.lat || 36.12;
            var height = focus.height || 7000.0;
            if (routeBounds) {
                lon = (routeBounds.west + routeBounds.east) / 2.0;
                lat = (routeBounds.south + routeBounds.north) / 2.0;
                var lonSpan = Math.max(0.003, routeBounds.east - routeBounds.west);
                var latSpan = Math.max(0.003, routeBounds.north - routeBounds.south);
                height = Math.max(getConfigValue("minimumFlyToHeight", 5000.0), Math.max(lonSpan, latSpan) * 260000.0);
            }
            viewer.camera.flyTo({
                destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
                orientation: {
                    heading: Cesium.Math.toRadians(0.0),
                    pitch: Cesium.Math.toRadians(-62.0),
                    roll: 0.0
                },
                duration: 1.1
            });
        }

        function updateUi() {
            setButtonActive(config.onButtonId, routeVisible || routeLoading);
            setButtonActive(config.offButtonId, !routeVisible && !routeLoading);
            setElementDisabled(config.moveButtonId, !routeVisible && !routeLoading);
            setElementDisabled(config.leftInputId, !routeVisible);
            setElementDisabled(config.rightInputId, !routeVisible);
            setElementDisabled(config.colorInputId, !routeVisible);
            setElementDisabled(config.alphaInputId, !routeVisible);
        }

        return {
            apply: applyRoute,
            remove: removeRoute,
            moveTo: moveToRoute,
            redraw: redrawFromInputs,
            updateUi: updateUi
        };
    }
/**************************************************************************
 * YEONGIL SIMPLE ROUTE LAYER FACTORY END
 **************************************************************************/
