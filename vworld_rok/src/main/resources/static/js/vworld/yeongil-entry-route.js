/**************************************************************************
 * YEONGIL ENTRY ROUTE LAYER START
 * - 다두포 해안 → 호미곶 북쪽 → TSS 합류 진입 항로 (북극항로 corridor 패턴)
 * - GeoJSON: static/data/routes/yeongil_entry_route.geojson
 * - corridor 샘플링/스무딩: arctic-routes.js 공용 헬퍼 재사용
 * - 상태/상수: app-state.js YEONGIL ENTRY ROUTE 블록
 **************************************************************************/

    // index.jsp corridor 좌/우폭·색·투명도
    function readYeongilEntryCorridorSettings() {
        return {
            leftNm: readNonNegativeNumber("yeongilEntryCorridorLeftNm", 0.2),
            rightNm: readNonNegativeNumber("yeongilEntryCorridorRightNm", 0.2),
            color: parseCesiumColor(readCssColor("yeongilEntryCorridorColor", "#ff9f1a"), "#ff9f1a"),
            alpha: readClampedNumber("yeongilEntryCorridorAlpha", 0.32, 0.05, 0.75)
        };
    }

    // 레이어 ON — GeoJSON 로드 후 중심선+corridor 렌더
    function applyYeongilEntryRoute(moveAfterLoad) {
        if (!viewer || !viewer.entities) {
            alert("viewer is not ready yet.");
            return;
        }
        if (yeongilEntryRouteLoading) {
            return;
        }

        removeYeongilEntryRoute(false);
        yeongilEntryRouteLoading = true;
        updateYeongilEntryRouteUi();

        ensureYeongilEntryRouteData(function () {
            rebuildYeongilEntryRouteDisplay();
            yeongilEntryRouteLoading = false;
            updateYeongilEntryRouteUi();
            requestSceneRender();
            if (moveAfterLoad) {
                moveToYeongilEntryRoute();
            }
        });
    }

    // GeoJSON 1회 fetch — yeongilEntryRouteGeoJson 캐시
    function ensureYeongilEntryRouteData(done) {
        if (yeongilEntryRouteGeoJson) {
            if (done) {
                done();
            }
            return;
        }
        var join = YEONGIL_ENTRY_ROUTE_URL.indexOf("?") >= 0 ? "&" : "?";
        var url = YEONGIL_ENTRY_ROUTE_URL + join + "_cb=" + Date.now();
        fetch(url, { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (geojson) {
                yeongilEntryRouteGeoJson = geojson;
                if (done) {
                    done();
                }
            })
            .catch(function (e) {
                console.error("Yeongil entry route load failed", e);
                clearYeongilEntryRouteEntities();
                yeongilEntryRouteVisible = false;
                yeongilEntryRouteLoading = false;
                updateYeongilEntryRouteUi();
                alert("Yeongil entry route GeoJSON load failed: " + YEONGIL_ENTRY_ROUTE_URL);
            });
    }

    // 레이어 OFF
    function removeYeongilEntryRoute(requestRender) {
        clearYeongilEntryRouteEntities();
        yeongilEntryRouteVisible = false;
        yeongilEntryRouteLoading = false;
        updateYeongilEntryRouteUi();
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    // 중심선·corridor entity 전부 제거 + bounds 초기화
    function clearYeongilEntryRouteEntities() {
        if (viewer && viewer.entities) {
            var all = yeongilEntryRouteEntities.concat(yeongilEntryCorridorEntities);
            for (var i = 0; i < all.length; i++) {
                try {
                    viewer.entities.remove(all[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        yeongilEntryRouteEntities = [];
        yeongilEntryCorridorEntities = [];
        yeongilEntryRouteBounds = null;
    }

    // GeoJSON features 순회 → 중심선 + corridor 재생성
    function rebuildYeongilEntryRouteDisplay() {
        if (!viewer || !viewer.entities || !yeongilEntryRouteGeoJson) {
            yeongilEntryRouteVisible = false;
            updateYeongilEntryRouteUi();
            return;
        }

        clearYeongilEntryRouteEntities();
        var features = yeongilEntryRouteGeoJson.features || [];
        var settings = readYeongilEntryCorridorSettings();
        for (var i = 0; i < features.length; i++) {
            addYeongilEntryRouteFeature(features[i]);
            addYeongilEntryCorridorForFeature(features[i], settings);
        }
        yeongilEntryRouteVisible = yeongilEntryRouteEntities.length > 0;
        updateYeongilEntryRouteUi();
        requestSceneRender();
    }

    // corridor 설정 변경 시 재그리기
    function redrawYeongilEntryRouteSettingsFromInputs() {
        if (!yeongilEntryRouteVisible || !yeongilEntryRouteGeoJson || !viewer || !viewer.entities) {
            updateYeongilEntryRouteUi();
            requestSceneRender();
            return;
        }
        rebuildYeongilEntryRouteDisplay();
    }

    // LineString feature → 중심선 polyline + waypoint + 라벨
    function addYeongilEntryRouteFeature(feature) {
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
                YEONGIL_ENTRY_ROUTE_CENTERLINE_HEIGHT_METERS
            ));
            expandYeongilEntryRouteBounds(lon, lat);
        }
        if (positions.length < 2) {
            return;
        }

        var color = parseCesiumColor(props.color, "#ff9f1a");
        var routeName = props.display_name || props.route_name || "Yeongil Entry Route";
        var routeLine = viewer.entities.add({
            name: routeName,
            polyline: {
                positions: positions,
                width: props.width || 5,
                clampToGround: false,
                material: color.withAlpha(0.92),
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilEntryRouteEntities.push(routeLine);

        var waypointLabels = props.waypoint_labels || [];
        for (var j = 0; j < coords.length; j++) {
            addYeongilEntryRouteWaypoint(coords[j], props, j, coords.length, color, waypointLabels[j]);
        }
        addYeongilEntryRouteLabel(resolveYeongilEntryRouteLabelCoordinate(coords, props), routeName, color);
    }

    // 라벨 좌표 — properties.label_coordinate 우선, 없으면 중간 waypoint
    function resolveYeongilEntryRouteLabelCoordinate(coords, props) {
        var labelCoord = props && props.label_coordinate;
        if (labelCoord && labelCoord.length >= 2) {
            return labelCoord;
        }
        return coords[Math.floor(coords.length / 2)];
    }

    // waypoint 점 + 선택적 텍스트 라벨
    function addYeongilEntryRouteWaypoint(coord, props, index, total, routeColor, labelText) {
        var lon = Number(coord[0]);
        var lat = Number(coord[1]);
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        var isEndpoint = index === 0 || index === total - 1;
        var point = viewer.entities.add({
            name: (props.route_name || "Yeongil Entry Route") + " waypoint " + index,
            position: Cesium.Cartesian3.fromDegrees(lon, lat, YEONGIL_ENTRY_ROUTE_WAYPOINT_HEIGHT_METERS),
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
        yeongilEntryRouteEntities.push(point);
    }

    // 항로명 라벨 entity
    function addYeongilEntryRouteLabel(coord, routeName, color) {
        var lon = Number(coord[0]);
        var lat = Number(coord[1]);
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        var label = viewer.entities.add({
            name: routeName + " label",
            position: Cesium.Cartesian3.fromDegrees(lon, lat, YEONGIL_ENTRY_ROUTE_LABEL_HEIGHT_METERS),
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
        yeongilEntryRouteEntities.push(label);
    }

    // LineString → 좌/우 corridor 폴리곤 + 경계선
    function addYeongilEntryCorridorForFeature(feature, settings) {
        if (!feature || !feature.geometry || feature.geometry.type !== "LineString") {
            return;
        }
        var coords = feature.geometry.coordinates || [];
        if (coords.length < 2) {
            return;
        }

        var props = feature.properties || {};
        var routeSettings = settings || readYeongilEntryCorridorSettings();
        var color = routeSettings.color || parseCesiumColor(props.color, "#ff9f1a");
        var alpha = routeSettings.alpha;
        var leftMeters = routeSettings.leftNm * NAUTICAL_MILE_METERS;
        var rightMeters = routeSettings.rightNm * NAUTICAL_MILE_METERS;
        if ((leftMeters + rightMeters) <= 0) {
            return;
        }

        var routeName = props.display_name || props.route_name || "Yeongil Entry Route";
        var sampledCenter = buildSampledRoutePoints(coords, YEONGIL_ENTRY_ROUTE_SAMPLE_STEP_METERS);
        if (!sampledCenter || sampledCenter.length < 2) {
            return;
        }
        sampledCenter = smoothRoutePointsOnGlobe(sampledCenter, YEONGIL_ENTRY_ROUTE_SMOOTHING_ITERATIONS);

        var fillBoundaryPair = buildRouteSegmentBoundaryPairPositions(
            sampledCenter,
            leftMeters,
            rightMeters,
            YEONGIL_ENTRY_ROUTE_FILL_HEIGHT_METERS
        );
        var boundaryPair = buildRouteSegmentBoundaryPairPositions(
            sampledCenter,
            leftMeters,
            rightMeters,
            YEONGIL_ENTRY_ROUTE_BOUNDARY_HEIGHT_METERS
        );

        addYeongilEntryCorridorFill(fillBoundaryPair, color, alpha, routeName);
        addYeongilEntryCorridorBoundaryLine(boundaryPair.left, color, "left", alpha);
        addYeongilEntryCorridorBoundaryLine(boundaryPair.right, color, "right", alpha);
    }

    // corridor fill — Cesium polygon 한계로 chunk 단위 분할
    function addYeongilEntryCorridorFill(boundaryPair, color, alpha, routeName) {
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
            addYeongilEntryCorridorFillRing(left, right, start, end, color, alpha, routeName, partIndex++);
            if (end >= maxIndex) {
                break;
            }
        }
    }

    // left/right 경계 사이 ring polygon 1조각
    function addYeongilEntryCorridorFillRing(left, right, start, end, color, alpha, routeName, partIndex) {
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
        yeongilEntryCorridorEntities.push(fill);
    }

    // corridor 좌/우 경계 polyline
    function addYeongilEntryCorridorBoundaryLine(positions, color, side, alpha) {
        if (positions.length < 2) {
            return;
        }
        var edge = viewer.entities.add({
            name: "Yeongil entry corridor " + side + " boundary",
            polyline: {
                positions: positions,
                width: 2,
                clampToGround: false,
                material: color.withAlpha(Math.min(0.95, alpha + 0.45)),
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        yeongilEntryCorridorEntities.push(edge);
    }

    // flyTo용 bounds 누적
    function expandYeongilEntryRouteBounds(lon, lat) {
        if (isNaN(lon) || isNaN(lat)) {
            return;
        }
        if (!yeongilEntryRouteBounds) {
            yeongilEntryRouteBounds = { west: lon, south: lat, east: lon, north: lat };
            return;
        }
        yeongilEntryRouteBounds.west = Math.min(yeongilEntryRouteBounds.west, lon);
        yeongilEntryRouteBounds.south = Math.min(yeongilEntryRouteBounds.south, lat);
        yeongilEntryRouteBounds.east = Math.max(yeongilEntryRouteBounds.east, lon);
        yeongilEntryRouteBounds.north = Math.max(yeongilEntryRouteBounds.north, lat);
    }

    // 카메라 flyTo — bounds 있으면 전체 항로 맞춤
    function moveToYeongilEntryRoute() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!yeongilEntryRouteVisible && !yeongilEntryRouteLoading) {
            applyYeongilEntryRoute(true);
            return;
        }

        var lon = YEONGIL_ENTRY_ROUTE_FOCUS.lon;
        var lat = YEONGIL_ENTRY_ROUTE_FOCUS.lat;
        var height = YEONGIL_ENTRY_ROUTE_FOCUS.height;
        if (yeongilEntryRouteBounds) {
            lon = (yeongilEntryRouteBounds.west + yeongilEntryRouteBounds.east) / 2.0;
            lat = (yeongilEntryRouteBounds.south + yeongilEntryRouteBounds.north) / 2.0;
            var lonSpan = Math.max(0.01, yeongilEntryRouteBounds.east - yeongilEntryRouteBounds.west);
            var latSpan = Math.max(0.01, yeongilEntryRouteBounds.north - yeongilEntryRouteBounds.south);
            height = Math.max(12000.0, Math.max(lonSpan, latSpan) * 280000.0);
        }
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(lon, lat, height),
            orientation: {
                heading: Cesium.Math.toRadians(0.0),
                pitch: Cesium.Math.toRadians(-58.0),
                roll: 0.0
            },
            duration: 1.2
        });
    }

    // 버튼 active/disabled 동기화
    function updateYeongilEntryRouteUi() {
        setButtonActive("yeongilEntryRouteOnButton", yeongilEntryRouteVisible || yeongilEntryRouteLoading);
        setButtonActive("yeongilEntryRouteOffButton", !yeongilEntryRouteVisible && !yeongilEntryRouteLoading);
        setElementDisabled("yeongilEntryRouteMoveButton", !yeongilEntryRouteVisible && !yeongilEntryRouteLoading);
        setElementDisabled("yeongilEntryCorridorLeftNm", !yeongilEntryRouteVisible);
        setElementDisabled("yeongilEntryCorridorRightNm", !yeongilEntryRouteVisible);
        setElementDisabled("yeongilEntryCorridorColor", !yeongilEntryRouteVisible);
        setElementDisabled("yeongilEntryCorridorAlpha", !yeongilEntryRouteVisible);
    }
/**************************************************************************
 * YEONGIL ENTRY ROUTE LAYER END
 **************************************************************************/
