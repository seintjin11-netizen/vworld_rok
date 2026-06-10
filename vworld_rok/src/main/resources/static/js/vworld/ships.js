/**************************************************************************
     * Ship prototype and AIS vessel layers START (kept separate from sea-mask tile logic)
     *************************************************************************/
    var shipFloatingModalZIndex = 40;

    function nextShipFloatingModalZIndex() {
        shipFloatingModalZIndex += 1;
        return shipFloatingModalZIndex;
    }

    // 테스트용 샘플 선박을 생성하고 주기적 애니메이션을 시작한다.
    function startShipPrototype() {
        if (!viewer || !viewer.entities || !viewer.scene || !viewer.scene.primitives) {
            alert("viewer 초기화 대기 중");
            return;
        }
        stopAisShips();
        var token = ++shipStartToken;
        stopShipTimerOnly();
        clearShipFleet();
        ensureShipPickingHandler();
        ensureShipPointCollection();

        resolveShipRoutesForFleet().then(function (routes) {
            if (token !== shipStartToken || !viewer || !viewer.entities) {
                return;
            }
            clearShipFleet();
            ensureShipPointCollection();
            for (var i = 0; i < shipPrototypeCount; i++) {
                shipFleet.push(createShipState(i, pickShipRouteForIndex(routes, i)));
            }
            shipSelectedIndex = null;
            updateShipPointAppearances();
            refreshShipModelEntities(true);
            renderAllShipTrails();
            shipTimer = setInterval(updateShipPrototype, shipTickSeconds * 1000);
            updateShipModeUi();
            requestSceneRender();
        }).catch(function (e) {
            console.warn("ship route validation failed, using fallback routes", e);
            if (token !== shipStartToken || !viewer || !viewer.entities) {
                return;
            }
            var routes = selectFallbackShipRoutes();
            clearShipFleet();
            ensureShipPointCollection();
            for (var i = 0; i < shipPrototypeCount; i++) {
                shipFleet.push(createShipState(i, pickShipRouteForIndex(routes, i)));
            }
            shipSelectedIndex = null;
            updateShipPointAppearances();
            refreshShipModelEntities(true);
            renderAllShipTrails();
            shipTimer = setInterval(updateShipPrototype, shipTickSeconds * 1000);
            updateShipModeUi();
            requestSceneRender();
        });
    }

    // 샘플 선박 애니메이션과 관련 entity/primitive를 모두 정리한다.
    function stopShipPrototype() {
        shipStartToken++;
        stopShipTimerOnly();
        clearShipFleet();
        destroyShipPickingHandler();
        updateShipModeUi();
        requestSceneRender();
    }

    // 샘플 선박 위치 갱신 interval만 중지한다.
    function stopShipTimerOnly() {
        if (shipTimer) {
            clearInterval(shipTimer);
            shipTimer = null;
        }
    }

    // 샘플 선박 point/model/trail 상태를 모두 비운다.
    function clearShipFleet() {
        clearAllShipTrailEntitiesOnly();
        clearAllShipModelEntities();
        if (viewer && viewer.scene && viewer.scene.primitives && shipPointCollection) {
            try {
                viewer.scene.primitives.remove(shipPointCollection);
            } catch (e) {
                console.warn(e);
            }
        }
        shipPointCollection = null;
        shipFleet = [];
        shipGlobalTick = 0;
        updateKoreaNmCircleShipStats();
    }

    // 샘플 선박 point primitive collection을 필요 시 생성한다.
    function ensureShipPointCollection() {
        if (shipPointCollection || !viewer || !viewer.scene || !viewer.scene.primitives) {
            return;
        }
        if (!Cesium.BillboardCollection) {
            console.warn("BillboardCollection is unavailable in this Cesium build.");
            return;
        }
        shipPointCollection = viewer.scene.primitives.add(new Cesium.BillboardCollection());
    }

    // 샘플 선박 point/model 클릭 선택 handler를 생성한다.
    function ensureShipPickingHandler() {
        if (shipPickHandler || !viewer || !viewer.scene || !viewer.scene.canvas || !Cesium.ScreenSpaceEventHandler) {
            return;
        }
        shipPickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        shipPickHandler.setInputAction(function (movement) {
            var index = findPickedShipIndex(movement.position);
            if (index !== null) {
                selectShip(index, false);
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        if (Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK) {
            shipPickHandler.setInputAction(function (movement) {
                if (typeof isYeongilTrackablePickTarget === "function" && isYeongilTrackablePickTarget(movement.position)) {
                    return;
                }
                var index = findPickedShipIndex(movement.position);
                if (index !== null) {
                    selectShip(index, false);
                }
            }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
        }
    }

    // 샘플 선박 클릭 handler를 제거한다.
    function destroyShipPickingHandler() {
        if (shipPickHandler) {
            try {
                shipPickHandler.destroy();
            } catch (e) {
                console.warn(e);
            }
            shipPickHandler = null;
        }
    }

    // AIS 선박 point 클릭/더블클릭 handler를 생성한다.
    function ensureAisShipPickingHandler() {
        if (aisShipPickHandler || !viewer || !viewer.scene || !viewer.scene.canvas || !Cesium.ScreenSpaceEventHandler) {
            return;
        }
        aisShipPickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        aisShipPickHandler.setInputAction(function (movement) {
            var vesselId = findPickedAisShipId(movement.position);
            if (vesselId) {
                selectAisShip(vesselId, false);
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
        if (Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK) {
            aisShipPickHandler.setInputAction(function (movement) {
                if (typeof isYeongilTrackablePickTarget === "function" && isYeongilTrackablePickTarget(movement.position)) {
                    return;
                }
                var vesselId = findPickedAisShipId(movement.position);
                if (vesselId) {
                    selectAisShip(vesselId, true);
                }
            }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
        }
    }

    // AIS 선박 클릭 handler를 제거한다.
    function destroyAisShipPickingHandler() {
        if (aisShipPickHandler) {
            try {
                aisShipPickHandler.destroy();
            } catch (e) {
                console.warn(e);
            }
            aisShipPickHandler = null;
        }
    }

    // AIS 선박 표시를 켜고 주기적 latest API polling을 시작한다.
    function setupAisShipCameraRefreshHook() {
        if (aisShipCameraRefreshHookInstalled || !viewer || !viewer.camera) {
            return;
        }
        var refreshOnCameraStop = function () {
            if (!aisShipEnabled) {
                return;
            }
            refreshAisShipModelEntities();
            requestSceneRender();
        };
        try {
            if (viewer.camera.moveEnd && viewer.camera.moveEnd.addEventListener) {
                viewer.camera.moveEnd.addEventListener(refreshOnCameraStop);
                aisShipCameraRefreshHookInstalled = true;
            }
        } catch (e) {
            console.warn("AIS camera refresh hook failed", e);
        }
    }

    function startAisShips() {
        if (!viewer || !viewer.scene || !viewer.scene.primitives) {
            alert("viewer 초기화 대기 중");
            return;
        }
        stopShipPrototype();
        aisShipEnabled = true;
        updateShipModeUi();
        ensureAisShipPointCollection();
        ensureAisShipPickingHandler();
        setupAisShipCameraRefreshHook();
        updateAisShips();
        if (aisShipTimer) {
            clearInterval(aisShipTimer);
        }
        aisShipTimer = setInterval(updateAisShips, aisShipPollSeconds * 1000);
    }

    // AIS 선박 polling과 화면 표시를 모두 중지한다.
    function stopAisShips() {
        aisShipEnabled = false;
        if (aisShipTimer) {
            clearInterval(aisShipTimer);
            aisShipTimer = null;
        }
        clearAisShips();
        destroyAisShipPickingHandler();
        closeAisShipDetailPopup();
        updateShipModeUi();
        requestSceneRender();
    }

    // AIS 선박 point primitive collection을 필요 시 생성한다.
    function ensureAisShipPointCollection() {
        if (aisShipPointCollection || !viewer || !viewer.scene || !viewer.scene.primitives) {
            return;
        }
        if (!Cesium.BillboardCollection) {
            console.warn("BillboardCollection is unavailable in this Cesium build.");
            return;
        }
        aisShipPointCollection = viewer.scene.primitives.add(new Cesium.BillboardCollection());
    }

    // AIS 선박 point와 선택 상태를 화면과 메모리에서 제거한다.
    function clearAisShips() {
        clearAllAisShipModelEntities();
        if (viewer && viewer.scene && viewer.scene.primitives && aisShipPointCollection) {
            try {
                viewer.scene.primitives.remove(aisShipPointCollection);
            } catch (e) {
                console.warn(e);
            }
        }
        aisShipPointCollection = null;
        aisShipById = {};
        selectedAisShipId = null;
        updateKoreaNmCircleShipStats();
    }

    // 백엔드 /api/ships/latest를 호출해 AIS 선박 point들을 갱신한다.
    function updateAisShips() {
        if (!aisShipEnabled || !window.fetch) {
            return;
        }
        ensureAisShipPointCollection();
        fetch(buildAisShipLatestUrl(aisShipUseViewBbox), { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (json) {
                renderAisShips(json && json.ships ? json.ships : []);
                requestSceneRender();
            })
            .catch(function (e) {
                console.warn("AIS ship update failed", e);
            });
    }

    // 현재 설정에 맞춰 AIS latest API URL과 bbox query string을 만든다.
    function buildAisShipLatestUrl(useViewBbox) {
        var params = ["limit=" + encodeURIComponent(aisShipLimit)];
        var rect = useViewBbox ? getCurrentViewRectangleDegrees() : null;
        if (rect) {
            params.push("west=" + encodeURIComponent(rect.west.toFixed(6)));
            params.push("south=" + encodeURIComponent(rect.south.toFixed(6)));
            params.push("east=" + encodeURIComponent(rect.east.toFixed(6)));
            params.push("north=" + encodeURIComponent(rect.north.toFixed(6)));
        }
        return AIS_SHIP_LATEST_URL + "?" + params.join("&");
    }

    // AIS 전체 선박 bbox를 조회한 뒤 해당 영역으로 카메라를 이동한다.
    function moveToAisShips() {
        if (!window.fetch) {
            return;
        }
        if (!aisShipEnabled) {
            startAisShips();
        }
        fetch(buildAisShipLatestUrl(false), { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (json) {
                var ships = json && json.ships ? json.ships : [];
                renderAisShips(ships);
                flyToAisShipBounds(ships);
                requestSceneRender();
            })
            .catch(function (e) {
                console.warn("AIS ship move failed", e);
                alert("AIS 선박 조회 실패: " + AIS_SHIP_LATEST_URL);
            });
    }

    // AIS 선박 배열의 bbox를 계산해 Cesium camera.flyTo에 넘긴다.
    function flyToAisShipBounds(ships) {
        if (!viewer || !viewer.camera || !ships || !ships.length) {
            alert("표시할 AIS 선박이 없습니다. /api/ships/status의 storedVessels를 확인하세요.");
            return;
        }
        var bounds = computeAisShipBounds(ships);
        if (!bounds) {
            return;
        }
        try {
            viewer.camera.flyTo({
                destination: Cesium.Rectangle.fromDegrees(
                    bounds.west,
                    bounds.south,
                    bounds.east,
                    bounds.north
                ),
                duration: 1.5
            });
        } catch (e) {
            console.warn("AIS camera flyTo failed", e);
        }
    }

    // AIS 선박 좌표들의 최소/최대 경위도 bbox를 계산한다.
    function computeAisShipBounds(ships) {
        var bounds = null;
        for (var i = 0; i < ships.length; i++) {
            var ship = ships[i];
            if (!ship || typeof ship.lon !== "number" || typeof ship.lat !== "number") {
                continue;
            }
            if (!bounds) {
                bounds = { west: ship.lon, south: ship.lat, east: ship.lon, north: ship.lat };
            } else {
                bounds.west = Math.min(bounds.west, ship.lon);
                bounds.south = Math.min(bounds.south, ship.lat);
                bounds.east = Math.max(bounds.east, ship.lon);
                bounds.north = Math.max(bounds.north, ship.lat);
            }
        }
        if (!bounds) {
            return null;
        }
        var padLon = Math.max(0.25, (bounds.east - bounds.west) * 0.15);
        var padLat = Math.max(0.25, (bounds.north - bounds.south) * 0.15);
        return {
            west: clampNumber(bounds.west - padLon, -180.0, 180.0),
            south: clampNumber(bounds.south - padLat, -90.0, 90.0),
            east: clampNumber(bounds.east + padLon, -180.0, 180.0),
            north: clampNumber(bounds.north + padLat, -90.0, 90.0)
        };
    }

    // 현재 카메라 화면에 보이는 지구 영역을 경위도 bbox로 변환한다.
    function getCurrentViewRectangleDegrees() {
        if (!viewer || !viewer.camera || !viewer.scene || !viewer.scene.globe) {
            return null;
        }
        try {
            var rect = viewer.camera.computeViewRectangle(viewer.scene.globe.ellipsoid);
            if (!rect) {
                return null;
            }
            return {
                west: normalizeLongitudeDegrees(Cesium.Math.toDegrees(rect.west)),
                south: clampNumber(Cesium.Math.toDegrees(rect.south), -90.0, 90.0),
                east: normalizeLongitudeDegrees(Cesium.Math.toDegrees(rect.east)),
                north: clampNumber(Cesium.Math.toDegrees(rect.north), -90.0, 90.0)
            };
        } catch (e) {
            return null;
        }
    }

    // 최신 AIS 선박 목록을 point primitive collection에 반영한다.
    function renderAisShips(ships) {
        if (!aisShipPointCollection) {
            return;
        }
        var seen = {};
        for (var i = 0; i < ships.length; i++) {
            var ship = ships[i];
            if (!ship || typeof ship.lon !== "number" || typeof ship.lat !== "number") {
                continue;
            }
            var key = ship.vesselId || (ship.mmsi ? "mmsi:" + ship.mmsi : null);
            if (!key) {
                continue;
            }
            seen[key] = true;
            upsertAisShipPoint(key, ship);
        }
        pruneAisShips(seen);
        refreshAisShipModelEntities();
        refreshKoreaNmCircleShipHighlights();
        updateShipModeUi();
        refreshSelectedAisShipDetailPopup();
    }

    // AIS 선박 point가 있으면 갱신하고 없으면 새 primitive로 추가한다.
    function upsertAisShipPoint(key, ship) {
        var current = aisShipById[key];
        var position = Cesium.Cartesian3.fromDegrees(ship.lon, ship.lat, aisShipHeightMeters);
        var pointPosition = Cesium.Cartesian3.fromDegrees(ship.lon, ship.lat, aisShipPointHeightMeters);
        var color = resolveAisShipPointColor(key, ship);
        var pixelSize = resolveAisShipPointSize(key, ship);
        var outlineColor = resolveAisShipOutlineColor(key);
        var outlineWidth = resolveAisShipOutlineWidth(key);
        var markerImage = getShipTriangleMarkerImage(color, outlineColor, outlineWidth);
        var markerScale = resolveShipTriangleMarkerScale(pixelSize);
        var markerRotation = 0.0;
        var markerAlignedAxis = buildShipMarkerHeadingAlignedAxis(pointPosition, resolveAisShipMarkerHeadingRadians(ship));
        if (!current) {
            current = {
                primitive: aisShipPointCollection.add({
                    position: pointPosition,
                    image: markerImage.image,
                    scale: markerScale,
                    rotation: markerRotation,
                    alignedAxis: markerAlignedAxis,
                    horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                    verticalOrigin: Cesium.VerticalOrigin.CENTER,
                    disableDepthTestDistance: shipMarkerDisableDepthTestDistance,
                    eyeOffset: shipMarkerEyeOffset,
                    scaleByDistance: shipMarkerScaleByDistance,
                    id: { type: "ais-ship", vesselId: key }
                }),
                position: position,
                data: ship,
                entity: null
            };
            markShipTriangleMarkerImage(current.primitive, markerImage);
            aisShipById[key] = current;
        } else {
            current.primitive.position = pointPosition;
            applyShipTriangleMarkerImage(current.primitive, markerImage);
            current.primitive.scale = markerScale;
            current.primitive.rotation = markerRotation;
            current.primitive.alignedAxis = markerAlignedAxis;
            current.position = position;
            current.data = ship;
        }
    }

    // AIS 선박의 선택/신선도 상태에 따라 point 색상을 결정한다.
    function resolveAisShipPointColor(key, ship) {
        if (ship && isLonLatInsideKoreaNmCircle(ship.lon, ship.lat)) {
            return getKoreaNmCircleShipInsideColor();
        }
        if (key && key === selectedAisShipId) {
            return Cesium.Color.fromCssColorString("#00e5ff");
        }
        return ship && ship.stale ? aisShipStalePointColor : aisShipPointColor;
    }

    // AIS 선박의 선택 상태에 따라 point 크기를 결정한다.
    function resolveAisShipPointSize(key, ship) {
        if (key && key === selectedAisShipId) {
            return 7.4;
        }
        return ship && ship.sog && ship.sog > 0.5 ? 5.0 : 4.4;
    }

    // AIS 선박 선택 상태에 따라 point 외곽선 색상을 결정한다.
    function resolveAisShipOutlineColor(key) {
        return key && key === selectedAisShipId
            ? Cesium.Color.fromCssColorString("#ffffff")
            : Cesium.Color.fromCssColorString("#221600");
    }

    // AIS 선박 선택 상태에 따라 point 외곽선 두께를 결정한다.
    function resolveAisShipOutlineWidth(key) {
        return key && key === selectedAisShipId ? 2.0 : 1.0;
    }

    function resolveAisShipMarkerHeadingRadians(ship) {
        var headingDegrees = getFiniteNumber(ship && ship.heading);
        if (headingDegrees === null || headingDegrees >= 360) {
            headingDegrees = getFiniteNumber(ship && ship.cog);
        }
        if (headingDegrees === null) {
            headingDegrees = 0;
        }
        return Cesium.Math.toRadians(headingDegrees);
    }

    function resolveSampleShipMarkerHeadingRadians(ship) {
        if (!ship || typeof ship.heading !== "number") {
            return 0.0;
        }
        return ship.heading - shipModelHeadingOffsetRadians;
    }

    function resolveShipTriangleMarkerScale(pixelSize) {
        return Math.max(0.32, Math.min(0.88, (pixelSize || shipPointPixelSize) / 9.5));
    }

    function getShipTriangleMarkerImage(fillColor, outlineColor, outlineWidth) {
        var fillKey = cesiumColorCacheKey(fillColor || shipPointColor);
        var outlineKey = cesiumColorCacheKey(outlineColor || Cesium.Color.fromCssColorString("#062234"));
        var widthKey = Math.max(1, Math.round(outlineWidth || 1));
        var cacheKey = "tri|" + fillKey + "|" + outlineKey + "|" + widthKey;
        if (shipMarkerImageCache[cacheKey]) {
            return shipMarkerImageCache[cacheKey];
        }
        var canvas = document.createElement("canvas");
        canvas.width = 28;
        canvas.height = 36;
        var ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(14, 3);
        ctx.lineTo(25, 33);
        ctx.lineTo(3, 33);
        ctx.closePath();
        ctx.fillStyle = cesiumColorToCanvasRgba(fillColor || shipPointColor, 0.95);
        ctx.strokeStyle = cesiumColorToCanvasRgba(outlineColor || Cesium.Color.fromCssColorString("#062234"), 0.95);
        ctx.lineWidth = Math.max(2, widthKey + 1);
        ctx.fill();
        ctx.stroke();
        shipMarkerImageCache[cacheKey] = {
            key: cacheKey,
            image: canvas
        };
        return shipMarkerImageCache[cacheKey];
    }

    function applyShipTriangleMarkerImage(primitive, markerImage) {
        if (!primitive || !markerImage || primitive._shipMarkerImageKey === markerImage.key) {
            return;
        }
        if (typeof primitive.setImage === "function") {
            primitive.setImage(markerImage.key, markerImage.image);
        } else {
            primitive.image = markerImage.image;
        }
        primitive._shipMarkerImageKey = markerImage.key;
    }

    function markShipTriangleMarkerImage(primitive, markerImage) {
        if (!primitive || !markerImage) {
            return primitive;
        }
        if (typeof primitive.setImage === "function") {
            primitive.setImage(markerImage.key, markerImage.image);
        }
        primitive._shipMarkerImageKey = markerImage.key;
        return primitive;
    }

    function buildShipMarkerAlignedAxis(position) {
        if (!position || !Cesium.Cartesian3) {
            return Cesium.Cartesian3.UNIT_Z;
        }
        var up = Cesium.Cartesian3.normalize(position, new Cesium.Cartesian3());
        var east = Cesium.Cartesian3.cross(Cesium.Cartesian3.UNIT_Z, up, new Cesium.Cartesian3());
        if (Cesium.Cartesian3.magnitudeSquared(east) < 1e-10) {
            east = Cesium.Cartesian3.cross(Cesium.Cartesian3.UNIT_X, up, east);
        }
        if (Cesium.Cartesian3.magnitudeSquared(east) < 1e-10) {
            return Cesium.Cartesian3.UNIT_Z;
        }
        Cesium.Cartesian3.normalize(east, east);
        var north = Cesium.Cartesian3.cross(up, east, new Cesium.Cartesian3());
        return Cesium.Cartesian3.normalize(north, north);
    }

    function buildShipMarkerHeadingAlignedAxis(position, headingRadians) {
        if (!position || !Cesium.Cartesian3) {
            return Cesium.Cartesian3.UNIT_Z;
        }
        try {
            var up = Cesium.Cartesian3.normalize(position, new Cesium.Cartesian3());
            var east = Cesium.Cartesian3.cross(Cesium.Cartesian3.UNIT_Z, up, new Cesium.Cartesian3());
            if (Cesium.Cartesian3.magnitudeSquared(east) < 1e-10) {
                east = Cesium.Cartesian3.cross(Cesium.Cartesian3.UNIT_X, up, east);
            }
            if (Cesium.Cartesian3.magnitudeSquared(east) < 1e-10) {
                return buildShipMarkerAlignedAxis(position);
            }
            Cesium.Cartesian3.normalize(east, east);
            var north = Cesium.Cartesian3.cross(up, east, new Cesium.Cartesian3());
            Cesium.Cartesian3.normalize(north, north);
            var heading = typeof headingRadians === "number" && isFinite(headingRadians) ? headingRadians : 0.0;
            var northPart = Cesium.Cartesian3.multiplyByScalar(north, Math.cos(heading), new Cesium.Cartesian3());
            var eastPart = Cesium.Cartesian3.multiplyByScalar(east, Math.sin(heading), new Cesium.Cartesian3());
            var axis = Cesium.Cartesian3.add(northPart, eastPart, new Cesium.Cartesian3());
            if (Cesium.Cartesian3.magnitudeSquared(axis) < 1e-10) {
                return buildShipMarkerAlignedAxis(position);
            }
            return Cesium.Cartesian3.normalize(axis, axis);
        } catch (e) {
            return buildShipMarkerAlignedAxis(position);
        }
    }

    function cesiumColorCacheKey(color) {
        if (!color) {
            return "none";
        }
        return [
            Math.round((color.red || 0) * 255),
            Math.round((color.green || 0) * 255),
            Math.round((color.blue || 0) * 255),
            Math.round((typeof color.alpha === "number" ? color.alpha : 1) * 255)
        ].join("-");
    }

    function cesiumColorToCanvasRgba(color, fallbackAlpha) {
        if (!color) {
            return "rgba(255,255,255," + fallbackAlpha + ")";
        }
        var alpha = typeof color.alpha === "number" ? color.alpha : fallbackAlpha;
        return "rgba("
            + Math.round((color.red || 0) * 255) + ","
            + Math.round((color.green || 0) * 255) + ","
            + Math.round((color.blue || 0) * 255) + ","
            + Math.max(0, Math.min(1, alpha)) + ")";
    }

    function getPickedAisShipId(picked) {
        if (!picked) {
            return null;
        }
        var id = picked.id || (picked.primitive ? picked.primitive.id : null);
        if (id && id.aisVesselId) {
            return id.aisVesselId;
        }
        if (id && id.type === "ais-ship" && id.vesselId) {
            return id.vesselId;
        }
        return null;
    }

    function findPickedAisShipId(windowPosition) {
        var vesselId = findFirstPickedValue(windowPosition, getPickedAisShipId);
        if (vesselId && isAisShipVisibleForPicking(vesselId)) {
            return vesselId;
        }
        return findNearestAisShipIdOnScreen(windowPosition);
    }

    // AIS 선박을 선택하고 필요하면 상세 팝업을 연다.
    function selectAisShip(vesselId, showDetails) {
        if (!vesselId || !aisShipById[vesselId]) {
            return;
        }
        selectedAisShipId = vesselId;
        refreshAisShipModelEntities();
        updateAllAisShipPointAppearances();
        if (showDetails) {
            //moveToAisShip(vesselId);
            showAisShipDetailPopup(aisShipById[vesselId].data, vesselId);
        }
        requestSceneRender();
    }

    // 모든 AIS point의 색상/크기/외곽선을 현재 선택 상태에 맞게 갱신한다.
    function updateAllAisShipPointAppearances() {
        for (var key in aisShipById) {
            if (!aisShipById.hasOwnProperty(key)) {
                continue;
            }
            updateAisShipPointAppearance(key);
        }
    }

    // 단일 AIS point의 시각 속성을 다시 계산해 적용한다.
    function updateAisShipPointAppearance(key) {
        var current = aisShipById[key];
        if (!current || !current.primitive) {
            return;
        }
        var color = resolveAisShipPointColor(key, current.data);
        var outlineColor = resolveAisShipOutlineColor(key);
        var outlineWidth = resolveAisShipOutlineWidth(key);
        applyShipTriangleMarkerImage(current.primitive, getShipTriangleMarkerImage(color, outlineColor, outlineWidth));
        current.primitive.scale = resolveShipTriangleMarkerScale(resolveAisShipPointSize(key, current.data));
        current.primitive.rotation = 0.0;
        current.primitive.alignedAxis = buildShipMarkerHeadingAlignedAxis(
            current.primitive.position,
            resolveAisShipMarkerHeadingRadians(current.data)
        );
        current.primitive.show = !aisShipModelEntities[key] || key === selectedAisShipId;
        if (current.entity && current.entity.model) {
            applyKoreaNmCircleModelStyle(current.entity.model, isCartesianInsideKoreaNmCircle(current.position));
        }
    }

    // 최신 응답에 없는 AIS 선박 point를 제거한다.
    function pruneAisShips(seen) {
        for (var key in aisShipById) {
            if (!aisShipById.hasOwnProperty(key) || seen[key]) {
                continue;
            }
            try {
                removeAisShipModelEntity(key);
                aisShipPointCollection.remove(aisShipById[key].primitive);
            } catch (e) {
                console.warn(e);
            }
            delete aisShipById[key];
            if (selectedAisShipId === key) {
                selectedAisShipId = null;
                closeAisShipDetailPopup(key);
            }
        }
    }

    // 카메라와 가까운 일부 AIS 선박을 Cruiseship.glb model entity로 승격/유지한다.
    function refreshAisShipModelEntities() {
        if (!viewer || !viewer.entities) {
            return;
        }
        var desired = buildDesiredAisShipModelIds();
        for (var key in aisShipModelEntities) {
            if (aisShipModelEntities.hasOwnProperty(key) && !desired[key]) {
                removeAisShipModelEntity(key);
            }
        }
        for (var desiredKey in desired) {
            if (desired.hasOwnProperty(desiredKey)) {
                ensureAisShipModelEntity(desiredKey);
            }
        }
        updateAllAisShipPointAppearances();
    }

    // 선택 선박과 카메라 주변 선박을 우선해 GLB 표시 대상 AIS vesselId를 고른다.
    function buildDesiredAisShipModelIds() {
        var desired = {};
        if (selectedAisShipId && aisShipById[selectedAisShipId]) {
            desired[selectedAisShipId] = true;
        }

        var cameraPosition = getCameraPosition();
        if (!cameraPosition) {
            return desired;
        }
        var ranked = [];
        for (var key in aisShipById) {
            if (!aisShipById.hasOwnProperty(key)) {
                continue;
            }
            var current = aisShipById[key];
            var ship = current ? current.data : null;
            if (!ship || !current.position) {
                continue;
            }
            if (!worldToWindowCoordinates(current.position)) {
                continue;
            }
            var distance = Cesium.Cartesian3.distance(cameraPosition, current.position);
            if (distance > aisShipGlbNearDistanceMeters) {
                continue;
            }
            ranked.push({
                key: key,
                distance: distance,
                stale: !!ship.stale,
                moving: !!(ship.sog && ship.sog > 0.5),
                sog: typeof ship.sog === "number" ? ship.sog : 0
            });
        }

        ranked.sort(function (a, b) {
            if (a.key === selectedAisShipId && b.key !== selectedAisShipId) {
                return -1;
            }
            if (b.key === selectedAisShipId && a.key !== selectedAisShipId) {
                return 1;
            }
            if (cameraPosition && Math.abs(a.distance - b.distance) > 1.0) {
                return a.distance - b.distance;
            }
            if (a.stale !== b.stale) {
                return a.stale ? 1 : -1;
            }
            if (a.moving !== b.moving) {
                return a.moving ? -1 : 1;
            }
            return b.sog - a.sog;
        });

        for (var i = 0; i < ranked.length && countMapKeys(desired) < aisShipModelMaxCount; i++) {
            desired[ranked[i].key] = true;
        }
        return desired;
    }

    // AIS 선박의 Cruiseship.glb model entity를 생성하거나 최신 AIS 위치/방향으로 갱신한다.
    function ensureAisShipModelEntity(key) {
        var current = aisShipById[key];
        if (!current || !current.data || !current.position || !viewer || !viewer.entities) {
            return;
        }
        var ship = current.data;
        var selected = key === selectedAisShipId;
        var orientation = buildAisShipModelOrientation(current.position, ship);
        var entity = aisShipModelEntities[key];
        if (!entity) {
            entity = viewer.entities.add({
                id: "ais-cruise-ship-glb-" + sanitizeEntityId(key),
                name: ship.name || key,
                position: current.position,
                orientation: orientation,
                model: {
                    uri: SHIP_MODEL_URL,
                    scale: aisShipModelScale * (selected ? 1.35 : 1.0),
                    minimumPixelSize: aisShipModelMinimumPixelSize,
                    maximumScale: aisShipModelMaximumScale,
                    runAnimations: true
                },
                label: {
                    text: selected ? buildAisShipLabelText(ship, key) : "",
                    font: "13px sans-serif",
                    fillColor: Cesium.Color.fromCssColorString("#ffd166"),
                    outlineColor: Cesium.Color.fromCssColorString("#0b1f33"),
                    outlineWidth: 3,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    pixelOffset: new Cesium.Cartesian2(0, -38),
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 420000.0)
                }
            });
            entity.aisVesselId = key;
            aisShipModelEntities[key] = entity;
        } else {
            entity.position = current.position;
            entity.orientation = orientation;
            entity.name = ship.name || key;
            if (entity.model) {
                entity.model.scale = aisShipModelScale * (selected ? 1.35 : 1.0);
            }
            if (entity.label) {
                entity.label.text = selected ? buildAisShipLabelText(ship, key) : "";
            }
        }
        current.entity = entity;
        applyKoreaNmCircleModelStyle(entity.model, isCartesianInsideKoreaNmCircle(current.position));
    }

    // AIS heading/cog(degree)를 Cruiseship.glb 방향 quaternion으로 변환한다.
    function buildAisShipModelOrientation(position, ship) {
        var headingDegrees = getFiniteNumber(ship && ship.heading);
        if (headingDegrees === null || headingDegrees >= 360) {
            headingDegrees = getFiniteNumber(ship && ship.cog);
        }
        if (headingDegrees === null) {
            headingDegrees = 0;
        }
        return buildShipOrientationFromHeading(
            position,
            Cesium.Math.toRadians(headingDegrees) + aisShipModelHeadingOffsetRadians,
            0
        );
    }

    // AIS 선박 선택 label 텍스트를 만든다.
    function buildAisShipLabelText(ship, key) {
        var name = ship && ship.name ? ship.name : key;
        var speed = ship && typeof ship.sog === "number" ? " / " + ship.sog.toFixed(1) + "kn" : "";
        return name + speed;
    }

    // Cesium Entity id로 안전하게 쓰도록 AIS vesselId 문자열을 정리한다.
    function sanitizeEntityId(value) {
        return String(value || "unknown").replace(/[^A-Za-z0-9_-]/g, "_");
    }

    // finite number면 숫자, 아니면 null을 반환한다.
    function getFiniteNumber(value) {
        return typeof value === "number" && isFinite(value) ? value : null;
    }

    // 지정 vesselId의 AIS GLB model entity를 제거한다.
    function removeAisShipModelEntity(key) {
        var entity = aisShipModelEntities[key];
        if (entity && viewer && viewer.entities) {
            try {
                viewer.entities.remove(entity);
            } catch (e) {
                console.warn(e);
            }
        }
        if (aisShipById[key]) {
            aisShipById[key].entity = null;
        }
        delete aisShipModelEntities[key];
    }

    // 모든 AIS GLB model entity를 제거한다.
    function clearAllAisShipModelEntities() {
        for (var key in aisShipModelEntities) {
            if (aisShipModelEntities.hasOwnProperty(key)) {
                removeAisShipModelEntity(key);
            }
        }
        aisShipModelEntities = {};
    }

    // 선택한 AIS 선박의 상세 정보를 modal에 렌더링한다.
    function showAisShipDetailPopup(ship, vesselId) {
        var modal = ensureAisShipDetailModal(vesselId);
        if (!modal) {
            return;
        }
        renderAisShipDetailPopupContent(modal, ship, vesselId);
        modal.classList.add("open");
        bringShipModalToFront(modal);
        enableDraggableShipModal(modal.id);
    }

    function ensureAisShipDetailModal(vesselId) {
        var modalId = buildAisShipDetailModalId(vesselId);
        var modal = document.getElementById(modalId);
        if (modal) {
            return modal;
        }
        modal = document.createElement("div");
        modal.id = modalId;
        modal.className = "ais-modal-backdrop floating-ship-modal ais-ship-detail-floating";
        modal.dataset.vesselId = vesselId || "";
        modal.innerHTML =
            "<div class=\"ais-modal ais-detail-modal\">"
            + "<div class=\"ais-modal-header\">"
            + "<div><small>AIS VESSEL DETAIL</small>"
            + "<h2 class=\"ais-modal-title ais-ship-detail-title\">선박 정보</h2></div>"
            + "<button class=\"ais-modal-close\" type=\"button\" aria-label=\"AIS 상세 닫기\">×</button>"
            + "</div>"
            + "<div class=\"ais-detail-grid ais-ship-detail-body\"></div>"
            + "</div>";
        document.body.appendChild(modal);

        var closeButton = modal.querySelector(".ais-modal-close");
        if (closeButton) {
            closeButton.addEventListener("click", function () {
                closeAisShipDetailPopup(vesselId);
            });
        }
        placeNewShipModalPanel(modal);
        enableDraggableShipModal(modal.id);
        return modal;
    }

    function renderAisShipDetailPopupContent(modal, ship, vesselId) {
        var title = modal.querySelector(".ais-ship-detail-title");
        var body = modal.querySelector(".ais-ship-detail-body");
        if (!title || !body) {
            return;
        }
        var displayName = ship && ship.name ? ship.name : vesselId;
        title.innerHTML = escapeHtml(displayName || "AIS 선박");
        var fields = [
            ["Vessel ID", vesselId],
            ["MMSI", ship ? ship.mmsi : null],
            ["IMO", ship ? ship.imo : null],
            ["Call Sign", ship ? ship.callSign : null],
            ["선박명", ship ? ship.name : null],
            ["선종", ship ? ship.shipType : null],
            ["목적지", ship ? ship.destination : null],
            ["ETA", ship ? ship.eta : null],
            ["승선원", ship ? ship.crewCount : null],
            ["수신 소스", ship ? ship.source : null],
            ["경도", ship && typeof ship.lon === "number" ? ship.lon.toFixed(6) : null],
            ["위도", ship && typeof ship.lat === "number" ? ship.lat.toFixed(6) : null],
            ["SOG", ship && typeof ship.sog === "number" ? ship.sog.toFixed(1) + " kn" : null],
            ["COG", ship && typeof ship.cog === "number" ? ship.cog.toFixed(1) + "°" : null],
            ["Heading", ship && typeof ship.heading === "number" ? ship.heading + "°" : null],
            ["항해 상태", ship ? ship.navStatus : null],
            ["AIS timestamp", ship ? ship.timestamp : null],
            ["수신 시각", ship ? ship.receivedAt : null],
            ["상태", ship && ship.stale ? "stale" : "live"]
        ];
        var html = "";
        for (var i = 0; i < fields.length; i++) {
            html += "<div class=\"ais-detail-item\"><span>"
                + escapeHtml(fields[i][0])
                + "</span><strong>"
                + escapeHtml(formatAisValue(fields[i][1]))
                + "</strong></div>";
        }
        html += "<div class=\"ais-detail-actions\">"
            + "<button type=\"button\" class=\"ais-move-to-ship-button\">선박으로 이동</button>"
            + "<button type=\"button\" class=\"ais-track-history-button\">항적보기</button>"
            + "</div>";
        body.innerHTML = html;
        var moveButton = body.querySelector(".ais-move-to-ship-button");
        if (moveButton) {
            moveButton.addEventListener("click", function () {
                moveToAisShip(vesselId);
            });
        }
        var trackButton = body.querySelector(".ais-track-history-button");
        if (trackButton) {
            trackButton.addEventListener("click", function () {
                showAisShipTrackHistory(vesselId);
            });
        }
    }

    // AIS 상세 modal을 닫는다.
    function closeAisShipDetailPopup(vesselId) {
        if (vesselId) {
            var target = document.getElementById(buildAisShipDetailModalId(vesselId));
            if (target) {
                closeSingleAisShipDetailModal(target);
            }
            return;
        }
        var modals = document.querySelectorAll(".ais-ship-detail-floating.open, #aisShipDetailModal.open");
        for (var i = 0; i < modals.length; i++) {
            closeSingleAisShipDetailModal(modals[i]);
        }
    }

    function closeSingleAisShipDetailModal(modal) {
        if (!modal) {
            return;
        }
        if (modal.classList.contains("ais-ship-detail-floating") && modal.parentNode) {
            modal.parentNode.removeChild(modal);
        } else {
            modal.classList.remove("open");
        }
    }

    // 열린 AIS 상세 팝업이 있으면 각 선박의 최신 polling 데이터로 내용을 다시 그린다.
    function refreshSelectedAisShipDetailPopup() {
        var modals = document.querySelectorAll(".ais-ship-detail-floating.open");
        for (var i = 0; i < modals.length; i++) {
            var modal = modals[i];
            var vesselId = modal.dataset.vesselId;
            var body = modal.querySelector(".ais-ship-detail-body");
            if (!vesselId || !aisShipById[vesselId]) {
                closeSingleAisShipDetailModal(modal);
                continue;
            }
            var scrollTop = body ? body.scrollTop : 0;
            renderAisShipDetailPopupContent(modal, aisShipById[vesselId].data, vesselId);
            if (body) {
                body.scrollTop = scrollTop;
            }
        }
    }

    // 현재 선택된 샘플 선박의 메모리 히스토리를 팝업과 지도 polyline으로 보여준다.
    function showSelectedSampleShipTrackHistory() {
        var ship = getSelectedShip();
        if (!ship) {
            alert("항적을 볼 샘플 선박을 먼저 클릭해 선택하세요.");
            return;
        }
        var points = ship.historyPoints ? ship.historyPoints.slice() : [];
        showShipTrackHistoryPopup({
            title: ship.name,
            subtitle: "샘플 선박 항적 / 저장 간격 " + shipHistorySampleSeconds + "초 / 최대 " + shipHistoryMaxPoints + "점",
            sourceType: "sample",
            points: points,
            lineColor: "#ffd166"
        });
    }

    // 현재 선택된 AIS 선박의 최근 항적을 백엔드 메모리 버퍼에서 가져와 보여준다.
    function showSelectedAisShipTrackHistory() {
        showAisShipTrackHistory(selectedAisShipId);
    }

    function showAisShipTrackHistory(vesselId) {
        if (!vesselId || !aisShipById[vesselId]) {
            alert("항적을 볼 AIS 선박을 먼저 클릭해 선택하세요.");
            return;
        }
        var current = aisShipById[vesselId];
        var displayName = current.data && current.data.name ? current.data.name : vesselId;
        var url = buildAisShipTrackUrl(vesselId);
        fetch(url, { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (json) {
                showShipTrackHistoryPopup({
                    title: displayName,
                    subtitle: "AIS 선박 항적 / 백엔드 메모리 최근 " + aisShipTrackHistoryLimit + "점",
                    sourceType: "ais",
                    points: json && json.points ? json.points : [],
                    lineColor: "#00e5ff"
                });
            })
            .catch(function (e) {
                console.warn("AIS track history failed", e);
                alert("AIS 항적 조회 실패: " + e.message);
            });
    }

    function buildAisShipTrackUrl(vesselId) {
        var encoded = encodeURIComponent(vesselId);
        var template = AIS_SHIP_TRACK_URL_TEMPLATE || "/api/ships/{vesselId}/track";
        var url = template.replace("{vesselId}", encoded);
        var separator = url.indexOf("?") >= 0 ? "&" : "?";
        return url + separator + "limit=" + encodeURIComponent(aisShipTrackHistoryLimit);
    }

    // 샘플/AIS 공통 항적보기 팝업을 생성하고 내용을 갱신한다.
    function showShipTrackHistoryPopup(options) {
        ensureShipTrackHistoryModal();
        clearShipTrackHistoryOverlay();
        var modal = document.getElementById("shipTrackHistoryModal");
        var title = document.getElementById("shipTrackHistoryTitle");
        var subTitle = document.getElementById("shipTrackHistorySubtitle");
        var body = document.getElementById("shipTrackHistoryBody");
        if (!modal || !title || !subTitle || !body) {
            return;
        }
        var points = normalizeTrackHistoryPoints(options.points || []);
        title.innerHTML = escapeHtml(options.title || "선박 항적");
        subTitle.innerHTML = escapeHtml(options.subtitle || "");
        drawShipTrackHistoryOverlay(points, options.lineColor || "#ffd166");
        body.innerHTML = buildShipTrackHistoryHtml(points, options.sourceType || "track");
        modal.classList.add("open");
        bringShipModalToFront(modal);
        enableDraggableShipModal("shipTrackHistoryModal");
    }

    function ensureShipTrackHistoryModal() {
        if (document.getElementById("shipTrackHistoryModal")) {
            return;
        }
        var modal = document.createElement("div");
        modal.id = "shipTrackHistoryModal";
        modal.className = "ais-modal-backdrop floating-ship-modal";
        modal.innerHTML =
            "<div class=\"ais-modal ship-track-modal\">"
            + "<div class=\"ais-modal-header\">"
            + "<div><small>VESSEL TRACK HISTORY</small>"
            + "<h2 id=\"shipTrackHistoryTitle\" class=\"ais-modal-title\">선박 항적</h2>"
            + "<p id=\"shipTrackHistorySubtitle\" class=\"ship-track-subtitle\"></p></div>"
            + "<button class=\"ais-modal-close\" type=\"button\" onclick=\"closeShipTrackHistoryPopup()\" aria-label=\"항적 닫기\">×</button>"
            + "</div>"
            + "<div id=\"shipTrackHistoryBody\" class=\"ship-track-body\"></div>"
            + "</div>";
        document.body.appendChild(modal);
        placeNewShipModalPanel(modal);
        enableDraggableShipModal("shipTrackHistoryModal");
    }

    function buildAisShipDetailModalId(vesselId) {
        return "aisShipDetailModal_" + encodeURIComponent(vesselId || "unknown").replace(/[^a-zA-Z0-9_-]/g, "_");
    }

    function placeNewShipModalPanel(backdrop) {
        var panel = backdrop ? backdrop.querySelector(".ais-modal") : null;
        if (!panel) {
            return;
        }
        var index = document.querySelectorAll(".ais-modal-backdrop.open, .ais-ship-detail-floating").length;
        var left = Math.min(Math.max(16, window.innerWidth - 560), 460 + (index % 7) * 28);
        var top = Math.min(Math.max(70, window.innerHeight - 420), 86 + (index % 7) * 26);
        panel.style.position = "fixed";
        panel.style.left = left + "px";
        panel.style.top = top + "px";
        panel.style.margin = "0";
        backdrop.style.alignItems = "stretch";
        backdrop.style.justifyContent = "stretch";
    }

    function bringShipModalToFront(backdrop) {
        if (backdrop) {
            backdrop.style.zIndex = String(nextShipFloatingModalZIndex());
        }
    }

    function enableDraggableShipModal(modalId) {
        var backdrop = document.getElementById(modalId);
        if (!backdrop || backdrop.dataset.dragReady === "true") {
            return;
        }
        var panel = backdrop.querySelector(".ais-modal");
        var header = backdrop.querySelector(".ais-modal-header");
        if (!panel || !header) {
            return;
        }

        backdrop.dataset.dragReady = "true";
        panel.addEventListener("mousedown", function () {
            bringShipModalToFront(backdrop);
        });
        header.addEventListener("mousedown", function (event) {
            bringShipModalToFront(backdrop);
            startShipModalDrag(event, panel, backdrop);
        });
    }

    function startShipModalDrag(event, panel, backdrop) {
        if (event.button !== 0 || isModalDragIgnoredTarget(event.target)) {
            return;
        }

        event.preventDefault();
        var rect = panel.getBoundingClientRect();
        var offsetX = event.clientX - rect.left;
        var offsetY = event.clientY - rect.top;
        panel.style.position = "fixed";
        panel.style.left = rect.left + "px";
        panel.style.top = rect.top + "px";
        panel.style.margin = "0";
        panel.classList.add("dragging");
        if (backdrop) {
            backdrop.style.alignItems = "stretch";
            backdrop.style.justifyContent = "stretch";
        }

        function onMouseMove(moveEvent) {
            moveShipModalPanel(panel, moveEvent.clientX - offsetX, moveEvent.clientY - offsetY);
        }

        function onMouseUp() {
            panel.classList.remove("dragging");
            document.removeEventListener("mousemove", onMouseMove);
            document.removeEventListener("mouseup", onMouseUp);
        }

        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
    }

    function moveShipModalPanel(panel, left, top) {
        var margin = 8;
        var rect = panel.getBoundingClientRect();
        var maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
        var maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
        var safeLeft = Math.min(Math.max(margin, left), maxLeft);
        var safeTop = Math.min(Math.max(margin, top), maxTop);
        panel.style.left = safeLeft + "px";
        panel.style.top = safeTop + "px";
    }

    function isModalDragIgnoredTarget(target) {
        return !!(target && target.closest && target.closest("button, input, select, textarea, a"));
    }

    function closeShipTrackHistoryPopup() {
        var modal = document.getElementById("shipTrackHistoryModal");
        if (modal) {
            modal.classList.remove("open");
        }
    }

    function clearShipTrackHistoryOverlay() {
        if (viewer && viewer.entities) {
            for (var i = 0; i < shipTrackHistoryEntities.length; i++) {
                try {
                    viewer.entities.remove(shipTrackHistoryEntities[i]);
                } catch (e) {
                    console.warn(e);
                }
            }
        }
        shipTrackHistoryEntities = [];
        requestSceneRender();
    }

    function normalizeTrackHistoryPoints(points) {
        var out = [];
        for (var i = 0; i < points.length; i++) {
            var point = points[i];
            if (!point || typeof point.lon !== "number" || typeof point.lat !== "number") {
                continue;
            }
            out.push(point);
        }
        return out;
    }

    function drawShipTrackHistoryOverlay(points, colorText) {
        if (!viewer || !viewer.entities || points.length < 2) {
            return;
        }
        var positions = [];
        for (var i = 0; i < points.length; i++) {
            positions.push(Cesium.Cartesian3.fromDegrees(points[i].lon, points[i].lat, shipHeightMeters + 80.0));
        }
        var color = Cesium.Color.fromCssColorString(colorText).withAlpha(0.92);
        var entity = viewer.entities.add({
            name: "selected vessel history",
            polyline: {
                positions: positions,
                width: 4,
                material: color,
                clampToGround: false
            }
        });
        shipTrackHistoryEntities.push(entity);
        requestSceneRender();
    }

    function buildShipTrackHistoryHtml(points, sourceType) {
        if (!points.length) {
            return "<div class=\"track-empty\">아직 저장된 항적점이 없습니다. "
                + (sourceType === "ais" ? "AIS 수신 후 최소 저장 간격만큼 기다린 뒤 다시 확인하세요." : "선박을 잠시 운항시킨 뒤 다시 확인하세요.")
                + "</div>";
        }
        var first = points[0];
        var last = points[points.length - 1];
        // 2026-05-26 항적 기록 내림차순을 위한 추가 
        var displayPoints = points.slice().sort(compareTrackPointTimestampDesc);
        var html = "<div class=\"track-history-summary\">"
            + "<div><span>저장 점</span><strong>" + points.length + "</strong></div>"
            + "<div><span>시작</span><strong>" + escapeHtml(formatTrackTime(first.timestamp)) + "</strong></div>"
            + "<div><span>최근</span><strong>" + escapeHtml(formatTrackTime(last.timestamp)) + "</strong></div>"
            + "<div><span>최근 SOG</span><strong>" + escapeHtml(formatTrackNumber(last.sog, 1, " kn")) + "</strong></div>"
            + "</div>"
            + "<div class=\"track-history-actions\">"
            + "<button type=\"button\" onclick=\"clearShipTrackHistoryOverlay()\">지도 항적 지우기</button>"
            + "</div>";
        html += "<table class=\"track-history-table\"><thead><tr>"
            + "<th>#</th><th>시간</th><th>위도</th><th>경도</th><th>SOG</th><th>COG</th><th>Heading</th>"
            + "</tr></thead><tbody>";
        var visibleCount = Math.min(displayPoints.length, 60);
        for (var i = 0; i < visibleCount; i++) {
            var point = displayPoints[i];
            html += "<tr>"
                + "<td>" + (i + 1) + "</td>"
                + "<td>" + escapeHtml(formatTrackTime(point.timestamp)) + "</td>"
                + "<td>" + escapeHtml(formatTrackNumber(point.lat, 5, "")) + "</td>"
                + "<td>" + escapeHtml(formatTrackNumber(point.lon, 5, "")) + "</td>"
                + "<td>" + escapeHtml(formatTrackNumber(point.sog, 1, "")) + "</td>"
                + "<td>" + escapeHtml(formatTrackNumber(point.cog, 1, "")) + "</td>"
                + "<td>" + escapeHtml(formatTrackNumber(point.heading, 1, "")) + "</td>"
                + "</tr>";
        }
        html += "</tbody></table>";
        return html;
    }

    // 항적기록 배열에 대한 비교 함수
    function compareTrackPointTimestampDesc(a, b) {
        return getTrackPointTimeMillis(b) - getTrackPointTimeMillis(a);
    }

    // 항적기록의 다양한 값 중 특정 값에 대한 비교 (timestamp)
    function getTrackPointTimeMillis(point) {
        if (!point || !point.timestamp) {
            return 0;
        }
        var time = new Date(point.timestamp).getTime();
        return isNaN(time) ? 0 : time;
    }

    function formatTrackTime(value) {
        if (!value) {
            return "-";
        }
        var date = new Date(value);
        if (isNaN(date.getTime())) {
            return value;
        }
        return formatClock(date);
    }

    function formatTrackNumber(value, digits, suffix) {
        return typeof value === "number" && isFinite(value) ? value.toFixed(digits) + (suffix || "") : "-";
    }

    // AIS 상세 표시에 쓸 값의 빈값 표시를 통일한다.
    function formatAisValue(value) {
        if (value === null || typeof value === "undefined" || value === "") {
            return "-";
        }
        return String(value);
    }

    // AIS 상세 값 렌더링 시 HTML 주입을 막기 위해 escape한다.
    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    // 백엔드 AIS 수신 상태와 저장된 선박 수를 확인한다.
    function checkAisShipStatus() {
        fetch(AIS_SHIP_STATUS_URL, { cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("HTTP " + res.status);
                }
                return res.json();
            })
            .then(function (json) {
                console.log("AIS ship status:", json);
                alert("AISStream enabled: " + json.aisstreamEnabled
                    + "\nconnected: " + json.aisstreamConnected
                    + "\nstored vessels: " + json.storedVessels
                    + "\nreceived messages: " + json.receivedMessages
                    + "\nlast received: " + (json.lastReceivedAt || "-")
                    + "\nlast error: " + (json.aisstreamLastError || "-"));
            })
            .catch(function (e) {
                console.warn("AIS status check failed", e);
                alert("AIS 상태 조회 실패: " + AIS_SHIP_STATUS_URL);
            });
    }

    // Cesium pick 결과에서 샘플 선박 index를 추출한다.
    function getPickedShipIndex(picked) {
        if (!picked) {
            return null;
        }
        if (picked.id && typeof picked.id.shipIndex !== "undefined") {
            return picked.id.shipIndex;
        }
        if (picked.primitive && picked.primitive.id && typeof picked.primitive.id.shipIndex !== "undefined") {
            return picked.primitive.id.shipIndex;
        }
        return null;
    }

    function findPickedShipIndex(windowPosition) {
        var index = findFirstPickedValue(windowPosition, getPickedShipIndex);
        if (typeof index === "number" && isSampleShipVisibleForPicking(index)) {
            return index;
        }
        return findNearestSampleShipIndexOnScreen(windowPosition);
    }

    function findFirstPickedValue(windowPosition, resolver) {
        if (!viewer || !viewer.scene || !windowPosition || typeof resolver !== "function") {
            return null;
        }
        try {
            if (viewer.scene.drillPick) {
                var pickedList = viewer.scene.drillPick(windowPosition, 32) || [];
                for (var i = 0; i < pickedList.length; i++) {
                    var value = resolver(pickedList[i]);
                    if (value !== null && typeof value !== "undefined") {
                        return value;
                    }
                }
            }
        } catch (e) {
            console.warn("ship drillPick failed; falling back to scene.pick", e);
        }
        try {
            return resolver(viewer.scene.pick(windowPosition));
        } catch (pickError) {
            console.warn("ship pick failed", pickError);
            return null;
        }
    }

    function findNearestAisShipIdOnScreen(windowPosition) {
        var bestKey = null;
        var bestDistanceSq = 22 * 22;
        for (var key in aisShipById) {
            if (!aisShipById.hasOwnProperty(key)) {
                continue;
            }
            var current = aisShipById[key];
            if (!current || !isAisShipVisibleForPicking(key)) {
                continue;
            }
            var screen = worldToWindowCoordinates(current.position);
            if (!screen) {
                continue;
            }
            var distSq = squaredWindowDistance(windowPosition, screen);
            if (distSq <= bestDistanceSq) {
                bestDistanceSq = distSq;
                bestKey = key;
            }
        }
        return bestKey;
    }

    function findNearestSampleShipIndexOnScreen(windowPosition) {
        var bestIndex = null;
        var bestDistanceSq = 22 * 22;
        for (var i = 0; i < shipFleet.length; i++) {
            var ship = shipFleet[i];
            if (!ship || !isSampleShipVisibleForPicking(ship.index)) {
                continue;
            }
            var screen = worldToWindowCoordinates(ship.position);
            if (!screen) {
                continue;
            }
            var distSq = squaredWindowDistance(windowPosition, screen);
            if (distSq <= bestDistanceSq) {
                bestDistanceSq = distSq;
                bestIndex = ship.index;
            }
        }
        return bestIndex;
    }

    function isAisShipVisibleForPicking(vesselId) {
        var current = vesselId ? aisShipById[vesselId] : null;
        return !!(current && current.position && isWorldPositionVisibleFromCamera(current.position));
    }

    function isSampleShipVisibleForPicking(index) {
        var ship = getShipByIndex(index);
        return !!(ship && ship.position && isWorldPositionVisibleFromCamera(ship.position));
    }

    function getShipByIndex(index) {
        if (typeof index !== "number") {
            index = Number(index);
        }
        if (!isFinite(index)) {
            return null;
        }
        if (shipFleet[index] && shipFleet[index].index === index) {
            return shipFleet[index];
        }
        for (var i = 0; i < shipFleet.length; i++) {
            if (shipFleet[i] && shipFleet[i].index === index) {
                return shipFleet[i];
            }
        }
        return null;
    }

    function isWorldPositionVisibleFromCamera(position) {
        if (!viewer || !viewer.scene || !viewer.camera || !position || !Cesium.Cartesian3) {
            return true;
        }
        try {
            var cameraPosition = viewer.camera.positionWC || viewer.camera.position;
            var cameraDirection = viewer.camera.directionWC || viewer.camera.direction;
            if (!cameraPosition) {
                return true;
            }

            if (cameraDirection) {
                var toPoint = Cesium.Cartesian3.subtract(position, cameraPosition, new Cesium.Cartesian3());
                if (Cesium.Cartesian3.dot(cameraDirection, toPoint) <= 0) {
                    return false;
                }
            }

            var ellipsoid = viewer.scene.globe && viewer.scene.globe.ellipsoid
                ? viewer.scene.globe.ellipsoid
                : (Cesium.Ellipsoid && Cesium.Ellipsoid.WGS84 ? Cesium.Ellipsoid.WGS84 : null);
            if (ellipsoid && Cesium.EllipsoidalOccluder) {
                var occluder = new Cesium.EllipsoidalOccluder(ellipsoid, cameraPosition);
                return occluder.isPointVisible(position);
            }

            if (ellipsoid && ellipsoid.maximumRadius && Cesium.Cartesian3.magnitude
                    && Cesium.Cartesian3.normalize) {
                var cameraDistance = Cesium.Cartesian3.magnitude(cameraPosition);
                if (cameraDistance > ellipsoid.maximumRadius) {
                    var cameraUnit = Cesium.Cartesian3.normalize(cameraPosition, new Cesium.Cartesian3());
                    var pointUnit = Cesium.Cartesian3.normalize(position, new Cesium.Cartesian3());
                    var horizonCos = ellipsoid.maximumRadius / cameraDistance;
                    var visibleDot = Cesium.Cartesian3.dot(cameraUnit, pointUnit);
                    return visibleDot >= Math.min(0.999999, horizonCos - 0.001);
                }
            }
            return true;
        } catch (e) {
            return true;
        }
    }

    function worldToWindowCoordinates(position) {
        if (!viewer || !viewer.scene || !position || !Cesium.SceneTransforms
                || !Cesium.SceneTransforms.wgs84ToWindowCoordinates) {
            return null;
        }
        try {
            if (!isWorldPositionVisibleFromCamera(position)) {
                return null;
            }
            var screen = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, position);
            var canvas = viewer.scene.canvas;
            if (!screen || !canvas || screen.x < 0 || screen.y < 0
                    || screen.x > canvas.clientWidth || screen.y > canvas.clientHeight) {
                return null;
            }
            return screen;
        } catch (e) {
            return null;
        }
    }

    function squaredWindowDistance(a, b) {
        var dx = (a.x || 0) - (b.x || 0);
        var dy = (a.y || 0) - (b.y || 0);
        return dx * dx + dy * dy;
    }

    // 검증된 항로 pool을 선박 index 기준으로 고르게 배분한다.
    function pickShipRouteForIndex(routes, index) {
        if (!routes || !routes.length) {
            return shipSafeLanes[0];
        }
        return routes[index % routes.length] || shipSafeLanes[0];
    }

    // 샘플 선박 한 대의 초기 위치, 속도, 경로, primitive 상태 객체를 만든다.
    function createShipState(index, sourceRoute) {
        var route = buildSafeShipRoute(sourceRoute, index);
        var routeIndex = Math.floor(Math.random() * route.length);
        var routeProgress = Math.random() * 0.55;
        var start = route[routeIndex];
        var next = getNextRoutePoint(route, routeIndex);
        var startLon = interpolateNumber(start.lon, next.lon, routeProgress);
        var startLat = interpolateNumber(start.lat, next.lat, routeProgress);
        var startPosition = Cesium.Cartesian3.fromDegrees(startLon, startLat, shipHeightMeters);
        var startHeading = computeRouteHeadingRadians(start, next) + shipModelHeadingOffsetRadians;
        var shipNo = formatShipNo(index + 1);
        var color = shipTrailPalette[index % shipTrailPalette.length];
        var baseSpeedMps = 7.5 + (Math.random() * 8.5);
        var primitive = addShipPointPrimitive(index, startPosition, startHeading);

        var ship = {
            index: index,
            name: "GICOMS-" + shipNo,
            entity: null,
            primitive: primitive,
            route: route,
            routeIndex: routeIndex,
            routeProgress: routeProgress,
            baseSpeedMps: baseSpeedMps,
            heading: startHeading,
            roll: 0.0,
            tickCount: index * shipTrailSampleEveryTicks,
            position: startPosition,
            color: color,
            trailPositions: [startPosition],
            trailLayer: [],
            trackStats: [],
            trackIntervalStart: new Date(),
            trackIntervalDistanceMeters: 0.0,
            trackIntervalElapsedSeconds: 0.0,
            totalDistanceMeters: 0.0,
            elapsedSeconds: 0.0,
            historyPoints: [],
            historyLastSampleSeconds: -shipHistorySampleSeconds
        };
        appendSampleShipHistoryPoint(ship, startPosition, true);
        return ship;
    }

    // 샘플 선박을 가벼운 point primitive로 지도에 추가한다.
    function addShipPointPrimitive(index, position, heading) {
        if (!shipPointCollection) {
            return null;
        }
        var markerImage = getShipTriangleMarkerImage(shipPointColor, Cesium.Color.fromCssColorString("#062234"), 1.0);
        var markerPosition = buildRaisedShipPointPosition(position);
        var primitive = shipPointCollection.add({
            position: markerPosition,
            image: markerImage.image,
            scale: resolveShipTriangleMarkerScale(shipPointPixelSize),
            rotation: 0.0,
            alignedAxis: buildShipMarkerHeadingAlignedAxis(
                markerPosition,
                typeof heading === "number" ? heading - shipModelHeadingOffsetRadians : 0.0
            ),
            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
            verticalOrigin: Cesium.VerticalOrigin.CENTER,
            disableDepthTestDistance: shipMarkerDisableDepthTestDistance,
            eyeOffset: shipMarkerEyeOffset,
            scaleByDistance: shipMarkerScaleByDistance,
            id: { type: "ship-point", shipIndex: index }
        });
        return markShipTriangleMarkerImage(primitive, markerImage);
    }

    // point primitive만 살짝 지표면 위로 띄워 카메라 각도에 따른 반달형 잘림을 완화한다.
    function buildRaisedShipPointPosition(position) {
        if (!position || !Cesium.Cartographic || !Cesium.Cartesian3) {
            return position;
        }
        try {
            var cartographic = Cesium.Cartographic.fromCartesian(position);
            return Cesium.Cartesian3.fromRadians(
                cartographic.longitude,
                cartographic.latitude,
                shipPointHeightMeters
            );
        } catch (e) {
            return position;
        }
    }

    // 후보 항로를 만들고 sea-mask route-check를 통과한 항로 pool을 준비한다.
    function resolveShipRoutesForFleet() {
        var candidates = buildShipRouteCandidates();
        if (!shipRouteValidationEnabled || !window.fetch) {
            return Promise.resolve(selectFallbackShipRoutes(candidates));
        }

        var selected = [];
        return selectValidatedShipRoutes(candidates, 0, selected).then(function () {
            if (selected.length < shipRoutePoolSize) {
                var fallback = selectFallbackShipRoutes(candidates);
                for (var i = 0; selected.length < shipRoutePoolSize && i < fallback.length; i++) {
                    selected.push(fallback[i]);
                }
            }
            return selected.length ? selected : selectFallbackShipRoutes(candidates);
        });
    }

    // 후보 항로들을 병렬 제한으로 검증해 필요한 개수만큼 선별한다.
    function selectValidatedShipRoutes(candidates, index, selected) {
        var limit = Math.min(candidates.length, shipRouteValidationMaxCandidates);
        var nextIndex = Math.max(0, index || 0);
        var concurrency = Math.max(1, Math.min(shipRouteValidationConcurrency || 1, 12));
        return new Promise(function (resolve) {
            var active = 0;
            var resolved = false;

            // 필요한 항로 수를 채웠거나 검증할 후보가 끝났으면 Promise를 완료한다.
            function finishIfDone() {
                if (resolved) {
                    return;
                }
                if (selected.length >= shipRoutePoolSize || (nextIndex >= limit && active === 0)) {
                    resolved = true;
                    resolve(selected);
                }
            }

            // 동시 실행 수 제한 안에서 다음 항로 검증 요청을 계속 발사한다.
            function launchMore() {
                if (resolved) {
                    return;
                }
                while (active < concurrency && selected.length < shipRoutePoolSize && nextIndex < limit) {
                    var route = candidates[nextIndex++];
                    active++;
                    validateShipRouteBySeaMask(route).then(function (inside) {
                        if (inside && selected.length < shipRoutePoolSize) {
                            selected.push(route);
                        }
                    }).catch(function () {
                        // Ignore individual candidate failures and keep searching.
                    }).then(function () {
                        active--;
                        launchMore();
                        finishIfDone();
                    });
                }
                finishIfDone();
            }

            launchMore();
        });
    }

    // 항로 좌표 배열을 백엔드 sea-mask route-check API로 검증한다.
    function validateShipRouteBySeaMask(route) {
        var points = cloneShipRoute(route);
        points.push({ lon: route[0].lon, lat: route[0].lat });
        return fetch(SHIP_ROUTE_CHECK_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                points: points,
                samplesPerSegment: shipRouteValidationSamples
            })
        }).then(function (res) {
            if (!res.ok) {
                return false;
            }
            return res.json();
        }).then(function (json) {
            return !!(json && json.inside);
        });
    }

    // 검증 실패나 부족 상황에서 사용할 fallback 항로 목록을 만든다.
    function selectFallbackShipRoutes(candidates) {
        var source = candidates && candidates.length ? candidates : shipSafeLanes;
        var routes = [];
        for (var i = 0; i < source.length && routes.length < shipRoutePoolSize; i++) {
            if (isRouteInsidePrototypeSea(source[i])) {
                routes.push(cloneShipRoute(source[i]));
            }
        }
        if (!routes.length) {
            routes.push(cloneShipRoute(shipSafeLanes[0]));
        }
        return routes;
    }

    // 샘플 선박 항로 후보를 지역/전역 설정에 맞춰 생성한다.
    function buildShipRouteCandidates() {
        if (shipUseGlobalRandomRoutes) {
            return buildGlobalShipRouteCandidates();
        }

        var candidates = [];
        for (var i = 0; i < shipSafeLanes.length; i++) {
            candidates.push(cloneShipRoute(shipSafeLanes[i]));
            for (var j = 0; j < shipRouteCandidateMultiplier; j++) {
                var lonJitter = (Math.random() - 0.5) * shipRouteJitterLon;
                var latJitter = (Math.random() - 0.5) * shipRouteJitterLat;
                var route = jitterShipRoute(shipSafeLanes[i], lonJitter, latJitter);
                if (isRouteInsidePrototypeSea(route)) {
                    candidates.push(route);
                }
            }
        }
        return shuffleShipRoutes(candidates);
    }

    // 전역 해양 bbox를 그리드 셀로 쪼갠 뒤, 각 셀에서 짧은 랜덤 워크 항로 후보를 만든다.
    function buildGlobalShipRouteCandidates() {
        var candidates = [];
        var cells = buildGlobalOceanCandidateCells();
        var targetCount = Math.max(shipRouteValidationMaxCandidates, shipRoutePoolSize * 3);

        if (!cells.length) {
            return shuffleShipRoutes(shipSafeLanes);
        }

        for (var i = 0; i < targetCount; i++) {
            var cell = cells[i % cells.length];
            candidates.push(buildGridOceanShipRouteCandidate(cell));
        }

        // Keep the old local lanes in the candidate list as a known-good fallback pool.
        for (var j = 0; j < shipSafeLanes.length; j++) {
            candidates.push(cloneShipRoute(shipSafeLanes[j]));
        }
        return shuffleShipRoutes(candidates);
    }

    // 대양권 bbox 목록을 일정 간격의 후보 셀로 분할한다.
    function buildGlobalOceanCandidateCells() {
        var cells = [];
        var lonStep = Math.max(2.0, shipGlobalGridLonStepDegrees || 10.0);
        var latStep = Math.max(2.0, shipGlobalGridLatStepDegrees || 7.0);

        for (var i = 0; i < shipGlobalSpawnRegions.length; i++) {
            var region = shipGlobalSpawnRegions[i];
            for (var south = region.south; south < region.north; south += latStep) {
                var north = Math.min(region.north, south + latStep);
                for (var west = region.west; west < region.east; west += lonStep) {
                    var east = Math.min(region.east, west + lonStep);
                    if (east - west >= 1.0 && north - south >= 1.0) {
                        cells.push({
                            name: region.name + "_" + cells.length,
                            west: west,
                            south: south,
                            east: east,
                            north: north
                        });
                    }
                }
            }
        }

        return shuffleShipCells(cells.length ? cells : shipGlobalSpawnRegions);
    }

    // 한 후보 셀 안에서 원형이 아닌 짧은 랜덤 워크 항로를 생성한다.
    function buildGridOceanShipRouteCandidate(cell) {
        var waypointCount = randomInteger(shipRandomRouteMinWaypoints, shipRandomRouteMaxWaypoints);
        var lonSpan = Math.max(1.0, cell.east - cell.west);
        var latSpan = Math.max(1.0, cell.north - cell.south);
        var margin = Math.max(0.05, shipGlobalGridCellMarginDegrees || 0.35);
        var marginLon = Math.min(margin, lonSpan * 0.24);
        var marginLat = Math.min(margin, latSpan * 0.24);
        var minLon = cell.west + marginLon;
        var maxLon = cell.east - marginLon;
        var minLat = cell.south + marginLat;
        var maxLat = cell.north - marginLat;
        var maxHop = Math.max(0.35, shipGlobalRouteMaxHopDegrees || 2.4);
        var maxHopLon = Math.min(maxHop, lonSpan * 0.42);
        var maxHopLat = Math.min(maxHop * 0.72, latSpan * 0.42);
        var route = [];
        var lon = randomInRange(minLon, maxLon);
        var lat = randomInRange(minLat, maxLat);
        var heading = Math.random() * Math.PI * 2.0;

        for (var i = 0; i < waypointCount; i++) {
            if (i > 0) {
                heading += Cesium.Math.toRadians(randomInRange(-78.0, 78.0));
                var lonStep = randomInRange(maxHopLon * 0.28, maxHopLon);
                var latStep = randomInRange(maxHopLat * 0.28, maxHopLat);
                lon += Math.cos(heading) * lonStep;
                lat += Math.sin(heading) * latStep;
            }

            lon = clampNumber(lon, minLon, maxLon);
            lat = clampNumber(lat, minLat, maxLat);
            route.push({
                lon: lon,
                lat: lat
            });
        }
        return route;
    }

    // 후보 셀 배열을 Fisher-Yates 방식으로 섞는다.
    function shuffleShipCells(cells) {
        var shuffled = [];
        for (var i = 0; i < cells.length; i++) {
            shuffled.push({
                name: cells[i].name,
                west: cells[i].west,
                south: cells[i].south,
                east: cells[i].east,
                north: cells[i].north
            });
        }
        for (var j = shuffled.length - 1; j > 0; j--) {
            var k = Math.floor(Math.random() * (j + 1));
            var tmp = shuffled[j];
            shuffled[j] = shuffled[k];
            shuffled[k] = tmp;
        }
        return shuffled;
    }

    // min/max 사이의 난수를 반환한다.
    function randomInRange(min, max) {
        if (max < min) {
            var tmp = min;
            min = max;
            max = tmp;
        }
        return min + Math.random() * (max - min);
    }

    // min/max 사이의 정수 난수를 반환한다.
    function randomInteger(min, max) {
        min = Math.ceil(min);
        max = Math.floor(max);
        return min + Math.floor(Math.random() * (max - min + 1));
    }

    // 항로 후보 배열을 Fisher-Yates 방식으로 섞는다.
    function shuffleShipRoutes(routes) {
        var shuffled = [];
        for (var i = 0; i < routes.length; i++) {
            shuffled.push(cloneShipRoute(routes[i]));
        }
        for (var j = shuffled.length - 1; j > 0; j--) {
            var k = Math.floor(Math.random() * (j + 1));
            var tmp = shuffled[j];
            shuffled[j] = shuffled[k];
            shuffled[k] = tmp;
        }
        return shuffled;
    }

    // 선박별로 진행 방향을 일부 반전해 같은 항로에서도 움직임을 분산한다.
    function buildSafeShipRoute(sourceRoute, shipIndex) {
        var base = cloneShipRoute(sourceRoute);
        if ((shipIndex + Math.floor(Math.random() * 2)) % 2 === 1) {
            base.reverse();
        }
        return base;
    }

    // 항로 좌표 배열을 얕은 복사 대신 새 객체 배열로 복제한다.
    function cloneShipRoute(route) {
        var cloned = [];
        for (var i = 0; i < route.length; i++) {
            cloned.push({ lon: route[i].lon, lat: route[i].lat });
        }
        return cloned;
    }

    // 항로 전체를 작은 경위도 offset만큼 이동해 후보 다양성을 만든다.
    function jitterShipRoute(route, lonOffset, latOffset) {
        var jittered = [];
        for (var i = 0; i < route.length; i++) {
            jittered.push({
                lon: route[i].lon + lonOffset,
                lat: route[i].lat + latOffset
            });
        }
        return jittered;
    }

    // 후보 항로의 모든 점이 프로토타입 해역 bbox 안에 있는지 확인한다.
    function isRouteInsidePrototypeSea(route) {
        for (var i = 0; i < route.length; i++) {
            if (!isPointInsidePrototypeSea(route[i])) {
                return false;
            }
        }
        return true;
    }

    // 단일 점이 프로토타입 해역 bbox 안에 있는지 확인한다.
    function isPointInsidePrototypeSea(point) {
        return point.lon >= shipPrototypeSeaBounds.west
            && point.lon <= shipPrototypeSeaBounds.east
            && point.lat >= shipPrototypeSeaBounds.south
            && point.lat <= shipPrototypeSeaBounds.north;
    }

    // 폐곡선 항로에서 현재 index 다음 지점을 반환한다.
    function getNextRoutePoint(route, index) {
        return route[(index + 1) % route.length];
    }

    // 모든 샘플 선박의 위치와 주변 GLB 모델 표시 상태를 주기적으로 갱신한다.
    function updateShipPrototype() {
        if (!viewer || !shipFleet.length) {
            return;
        }

        shipGlobalTick++;
        for (var i = 0; i < shipFleet.length; i++) {
            updateShipState(shipFleet[i]);
        }
        if (shipGlobalTick % shipGlbRefreshEveryTicks === 0) {
            refreshShipModelEntities(false);
        }
        refreshKoreaNmCircleShipHighlights();
        requestSceneRender();
    }

    // 단일 샘플 선박의 경로 진행, heading, roll, trail 통계를 갱신한다.
    function updateShipState(ship) {
        if (!ship || ship.route.length < 2) {
            return;
        }

        var from = ship.route[ship.routeIndex];
        var to = getNextRoutePoint(ship.route, ship.routeIndex);
        var distance = approximateDistanceMeters(from, to);
        var stepDistance = getShipSpeedMps(ship) * shipTickSeconds;
        var step = distance <= 0 ? 1 : (stepDistance / distance);
        ship.routeProgress += step;

        while (ship.routeProgress >= 1.0) {
            ship.routeProgress -= 1.0;
            ship.routeIndex = (ship.routeIndex + 1) % ship.route.length;
            from = ship.route[ship.routeIndex];
            to = getNextRoutePoint(ship.route, ship.routeIndex);
            distance = approximateDistanceMeters(from, to);
        }

        var lon = interpolateNumber(from.lon, to.lon, ship.routeProgress);
        var lat = interpolateNumber(from.lat, to.lat, ship.routeProgress);
        var position = Cesium.Cartesian3.fromDegrees(lon, lat, shipHeightMeters);
        var targetHeading = computeRouteHeadingRadians(from, to) + shipModelHeadingOffsetRadians;
        var turnDelta = shortestAngleDifference(ship.heading, targetHeading);
        var maxTurnStep = Cesium.Math.toRadians(shipTurnRateDegreesPerSecond) * shipTickSeconds;
        ship.heading = approachAngle(ship.heading, targetHeading, maxTurnStep);
        var rollRatio = clampNumber(turnDelta / Cesium.Math.toRadians(45.0), -1.0, 1.0);
        var targetRoll = -rollRatio * Cesium.Math.toRadians(shipMaxRollDegrees);
        ship.roll = interpolateNumber(ship.roll, targetRoll, shipRollSmoothing);
        var orientation = buildShipOrientationFromHeading(position, ship.heading, ship.roll);

        ship.position = position;
        if (ship.primitive) {
            var markerPosition = buildRaisedShipPointPosition(position);
            ship.primitive.position = markerPosition;
            ship.primitive.alignedAxis = buildShipMarkerHeadingAlignedAxis(
                markerPosition,
                resolveSampleShipMarkerHeadingRadians(ship)
            );
            ship.primitive.rotation = 0.0;
        }
        if (ship.entity) {
            ship.entity.position = position;
            ship.entity.orientation = orientation;
        }
        ship.tickCount++;
        updateShipTrackStats(ship, stepDistance);
        appendSampleShipHistoryPoint(ship, position, false);
        if (shouldTrackShip(ship) && ship.tickCount % shipTrailSampleEveryTicks === 0) {
            appendShipTrailPosition(ship, position);
        }
    }

    // 추적 대상 선박의 trail 좌표를 추가하고 오래된 좌표를 제한한다.
    function appendShipTrailPosition(ship, position) {
        ship.trailPositions.push(position);
        if (ship.trailPositions.length > shipTrailMaxPoints) {
            ship.trailPositions.shift();
        }
        renderShipTrail(ship);
    }

    // 현재 추적 대상인 모든 샘플 선박 trail을 다시 그린다.
    function renderAllShipTrails() {
        for (var i = 0; i < shipFleet.length; i++) {
            if (shouldTrackShip(shipFleet[i])) {
                renderShipTrail(shipFleet[i]);
            }
        }
    }

    // 단일 샘플 선박 trail을 시간 흐름이 보이는 polyline 조각으로 렌더링한다.
    function renderShipTrail(ship) {
        if (!viewer || !viewer.entities) {
            return;
        }
        clearShipTrailEntitiesOnly(ship);
        if (!shipTrailVisible || !ship) {
            return;
        }
        if (ship.index === shipSelectedIndex) {
            renderSelectedShipHeadingLine(ship);
            return;
        }
        if (!ship.trailPositions || ship.trailPositions.length < 2) {
            return;
        }

        for (var i = 1; i < ship.trailPositions.length; i++) {
            var ageRatio = i / (ship.trailPositions.length - 1);
            var alpha = 0.08 + 0.72 * ageRatio;
            var width = Math.max(1.5, shipTrailSegmentWidth * ageRatio);
            var segment = viewer.entities.add({
                name: ship.name + " trail segment",
                polyline: {
                    positions: [ship.trailPositions[i - 1], ship.trailPositions[i]],
                    width: width,
                    material: ship.color.withAlpha(alpha),
                    clampToGround: false
                }
            });
            ship.trailLayer.push(segment);
        }
    }

    // 선택 선박은 과거 항적 대신 heading 앞쪽 방향선을 그려 진행 방향을 바로 읽게 한다.
    function renderSelectedShipHeadingLine(ship) {
        var positions = buildSelectedShipHeadingLinePositions(ship);
        if (!positions) {
            return;
        }
        var line = viewer.entities.add({
            name: ship.name + " heading line",
            polyline: {
                positions: positions,
                width: Math.max(2.0, shipTrailSegmentWidth),
                material: ship.color.withAlpha(0.78),
                clampToGround: false
            }
        });
        ship.trailLayer.push(line);
    }

    function buildSelectedShipHeadingLinePositions(ship) {
        if (!ship || !ship.position || !Cesium.Cartographic || !Cesium.Cartesian3) {
            return null;
        }
        var current = Cesium.Cartographic.fromCartesian(ship.position);
        if (!current) {
            return null;
        }
        var heading = normalizeAngle(ship.heading - shipModelHeadingOffsetRadians);
        var distanceMeters = typeof selectedShipHeadingLineMeters === "number" && selectedShipHeadingLineMeters > 0
            ? selectedShipHeadingLineMeters
            : 6500.0;
        var height = shipHeightMeters + 10.0;
        var start = Cesium.Cartesian3.fromRadians(current.longitude, current.latitude, height);
        var endCartographic = computeDestinationCartographic(current, heading, distanceMeters);
        if (!endCartographic) {
            return null;
        }
        var end = Cesium.Cartesian3.fromRadians(endCartographic.longitude, endCartographic.latitude, height);
        return [start, end];
    }

    function computeDestinationCartographic(start, bearingRadians, distanceMeters) {
        var radius = 6378137.0;
        var angularDistance = distanceMeters / radius;
        var lat1 = start.latitude;
        var lon1 = start.longitude;
        var sinLat1 = Math.sin(lat1);
        var cosLat1 = Math.cos(lat1);
        var sinAngular = Math.sin(angularDistance);
        var cosAngular = Math.cos(angularDistance);
        var lat2 = Math.asin(
            sinLat1 * cosAngular + cosLat1 * sinAngular * Math.cos(bearingRadians)
        );
        var lon2 = lon1 + Math.atan2(
            Math.sin(bearingRadians) * sinAngular * cosLat1,
            cosAngular - sinLat1 * Math.sin(lat2)
        );
        return new Cesium.Cartographic(
            Cesium.Math.negativePiToPi(lon2),
            lat2,
            start.height
        );
    }

    // 선박 이동 거리와 통계 구간 누적값을 갱신한다.
    function updateShipTrackStats(ship, stepDistanceMeters) {
        ship.elapsedSeconds += shipTickSeconds;
        ship.trackIntervalElapsedSeconds += shipTickSeconds;
        ship.trackIntervalDistanceMeters += stepDistanceMeters;
        ship.totalDistanceMeters += stepDistanceMeters;

        if (ship.trackIntervalElapsedSeconds >= shipStatsIntervalSeconds) {
            pushShipTrackStat(ship);
        }
    }

    // 시각적 trail과 별도로, 항적보기 팝업에서 조회할 샘플 선박 히스토리를 메모리에 쌓는다.
    function appendSampleShipHistoryPoint(ship, position, force) {
        if (!ship || !position || !Cesium.Cartographic) {
            return;
        }
        var elapsed = ship.elapsedSeconds || 0;
        if (!force && elapsed - (ship.historyLastSampleSeconds || 0) < shipHistorySampleSeconds) {
            return;
        }
        try {
            var cartographic = Cesium.Cartographic.fromCartesian(position);
            var headingDegrees = normalizeDegrees(Cesium.Math.toDegrees(ship.heading - shipModelHeadingOffsetRadians));
            ship.historyPoints.push({
                vesselId: String(ship.index),
                name: ship.name,
                timestamp: new Date().toISOString(),
                lon: Cesium.Math.toDegrees(cartographic.longitude),
                lat: Cesium.Math.toDegrees(cartographic.latitude),
                sog: getShipSpeedMps(ship) * 1.943844,
                cog: headingDegrees,
                heading: headingDegrees,
                source: "sample"
            });
            while (ship.historyPoints.length > shipHistoryMaxPoints) {
                ship.historyPoints.shift();
            }
            ship.historyLastSampleSeconds = elapsed;
        } catch (e) {
            console.warn("sample ship history append failed", e);
        }
    }

    // 현재 통계 구간의 평균 속도와 이동거리를 선박 상태에 저장한다.
    function pushShipTrackStat(ship) {
        var now = new Date();
        var seconds = ship.trackIntervalElapsedSeconds || shipStatsIntervalSeconds;
        var avgSpeedMps = ship.trackIntervalDistanceMeters / seconds;
        if (shouldTrackShip(ship)) {
            ship.trackStats.push({
                startedAt: ship.trackIntervalStart,
                endedAt: now,
                seconds: seconds,
                distanceMeters: ship.trackIntervalDistanceMeters,
                avgSpeedMps: avgSpeedMps,
                avgSpeedKnots: avgSpeedMps * 1.943844
            });
            if (ship.trackStats.length > 12) {
                ship.trackStats.shift();
            }
        }
        ship.trackIntervalStart = now;
        ship.trackIntervalDistanceMeters = 0.0;
        ship.trackIntervalElapsedSeconds = 0.0;
    }

    // 선택 선박 또는 대표 선박의 최근 항적 통계를 alert로 보여준다.
    function showShipTrackStats() {
        if (!shipFleet.length) {
            alert("선박 프로토타입이 꺼져 있습니다.");
            return;
        }

        var selected = getSelectedShip();
        var message = "선박 항적 통계"
            + "\n전체 선박: " + shipFleet.length + "대"
            + "\nGLB 표시: " + countShipModelEntities() + "대"
            + "\n통계 구간: " + (shipStatsIntervalSeconds / 60).toFixed(0) + "분 단위"
            + "\n속도 모드: x" + getShipSpeedMultiplier().toFixed(0);

        if (selected) {
            message += "\n\n선택 선박: " + selected.name
                + "\n현재 속도: " + (getShipSpeedMps(selected) * 1.943844).toFixed(1) + " kn"
                + "\n총 이동거리: " + (selected.totalDistanceMeters / 1000.0).toFixed(2) + " km"
                + "\n현재 구간: " + (selected.trackIntervalDistanceMeters / 1000.0).toFixed(2) + " km";
        }

        if (!selected || !selected.trackStats.length) {
            message += "\n\n아직 선택 선박의 완료된 1분 구간이 없습니다.";
            alert(message);
            return;
        }

        message += "\n\n선택 선박 최근 구간";
        var start = Math.max(0, selected.trackStats.length - 5);
        for (var j = start; j < selected.trackStats.length; j++) {
            var stat = selected.trackStats[j];
            message += "\n" + formatClock(stat.startedAt) + " ~ " + formatClock(stat.endedAt)
                + " / " + (stat.distanceMeters / 1000.0).toFixed(2) + " km"
                + " / " + stat.avgSpeedKnots.toFixed(1) + " kn";
        }
        alert(message);
    }

    // 샘플 선박 trail entity만 모두 제거한다.
    function clearAllShipTrailEntitiesOnly() {
        for (var i = 0; i < shipFleet.length; i++) {
            clearShipTrailEntitiesOnly(shipFleet[i]);
        }
    }

    // 단일 샘플 선박의 trail entity만 제거한다.
    function clearShipTrailEntitiesOnly(ship) {
        if (!ship) {
            return;
        }
        if (!viewer || !viewer.entities) {
            ship.trailLayer = [];
            return;
        }
        for (var i = 0; i < ship.trailLayer.length; i++) {
            try {
                viewer.entities.remove(ship.trailLayer[i]);
            } catch (e) {
                console.warn(e);
            }
        }
        ship.trailLayer = [];
    }

    // 카메라와 가까운 일부 샘플 선박만 GLB 모델 entity로 승격/유지한다.
    function refreshShipModelEntities(force) {
        if (!viewer || !viewer.entities || !shipFleet.length) {
            return;
        }
        var desired = buildDesiredShipModelIndexes();
        for (var key in shipModelEntities) {
            if (shipModelEntities.hasOwnProperty(key) && !desired[key]) {
                removeShipModelEntity(Number(key));
            }
        }
        for (var desiredKey in desired) {
            if (desired.hasOwnProperty(desiredKey)) {
                ensureShipModelEntity(shipFleet[Number(desiredKey)]);
            }
        }
        updateShipPointAppearances();
    }

    // 선택 선박과 카메라 근처 선박을 기준으로 GLB 모델 표시 대상 index를 고른다.
    function buildDesiredShipModelIndexes() {
        var desired = {};
        var selected = getSelectedShip();
        if (selected) {
            desired[String(selected.index)] = true;
        }
        if (shipFleet.length) {
            desired["0"] = true;
        }

        var cameraPosition = getCameraPosition();
        if (!cameraPosition) {
            return desired;
        }

        var ranked = [];
        for (var i = 0; i < shipFleet.length; i++) {
            var ship = shipFleet[i];
            if (!ship || !ship.position) {
                continue;
            }
            var distance = Cesium.Cartesian3.distance(cameraPosition, ship.position);
            if (distance <= shipGlbNearDistanceMeters) {
                ranked.push({ index: ship.index, distance: distance });
            }
        }
        ranked.sort(function (a, b) {
            return a.distance - b.distance;
        });

        for (var j = 0; j < ranked.length && countMapKeys(desired) < shipGlbMaxCount; j++) {
            desired[String(ranked[j].index)] = true;
        }
        return desired;
    }

    // 샘플 선박의 Cruiseship.glb model entity를 생성하거나 갱신한다.
    function ensureShipModelEntity(ship) {
        if (!ship || !viewer || !viewer.entities) {
            return;
        }
        var key = String(ship.index);
        var selected = ship.index === shipSelectedIndex;
        var orientation = buildShipOrientationFromHeading(ship.position, ship.heading, ship.roll);
        if (!shipModelEntities[key]) {
            var entity = viewer.entities.add({
                id: "prototype-cruise-ship-glb-" + ship.index,
                name: ship.name,
                position: ship.position,
                orientation: orientation,
                model: {
                    uri: SHIP_MODEL_URL,
                    scale: shipScale * (selected ? 1.0 : 0.72),
                    minimumPixelSize: shipMinimumPixelSize,
                    maximumScale: shipMaximumScale,
                    runAnimations: true
                },
                label: {
                    text: selected ? ship.name + " SELECTED" : ship.name,
                    font: selected ? "15px sans-serif" : "13px sans-serif",
                    fillColor: selected ? shipPointSelectedColor : Cesium.Color.WHITE,
                    outlineColor: Cesium.Color.fromCssColorString("#0b1f33"),
                    outlineWidth: 3,
                    style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                    pixelOffset: new Cesium.Cartesian2(0, selected ? -44 : -34),
                    verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                    distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, selected ? 650000.0 : 140000.0)
                }
            });
            entity.shipIndex = ship.index;
            shipModelEntities[key] = entity;
            ship.entity = entity;
        } else {
            ship.entity = shipModelEntities[key];
            ship.entity.position = ship.position;
            ship.entity.orientation = orientation;
            if (ship.entity.model) {
                ship.entity.model.scale = shipScale * (selected ? 1.0 : 0.72);
            }
            if (ship.entity.label) {
                ship.entity.label.text = selected ? ship.name + " SELECTED" : ship.name;
                ship.entity.label.fillColor = selected ? shipPointSelectedColor : Cesium.Color.WHITE;
                ship.entity.label.pixelOffset = new Cesium.Cartesian2(0, selected ? -44 : -34);
            }
        }
        if (ship.entity && ship.entity.model) {
            applyKoreaNmCircleModelStyle(ship.entity.model, isCartesianInsideKoreaNmCircle(ship.position));
        }
    }

    // 지정 index의 GLB model entity를 제거한다.
    function removeShipModelEntity(index) {
        var key = String(index);
        var entity = shipModelEntities[key];
        if (entity && viewer && viewer.entities) {
            try {
                viewer.entities.remove(entity);
            } catch (e) {
                console.warn(e);
            }
        }
        if (shipFleet[index]) {
            shipFleet[index].entity = null;
        }
        delete shipModelEntities[key];
    }

    // 모든 샘플 선박 GLB model entity를 제거한다.
    function clearAllShipModelEntities() {
        for (var key in shipModelEntities) {
            if (shipModelEntities.hasOwnProperty(key)) {
                removeShipModelEntity(Number(key));
            }
        }
        shipModelEntities = {};
    }

    // 샘플 선박 point의 선택/관심/모델 대체 표시 상태를 갱신한다.
    function updateShipPointAppearances() {
        for (var i = 0; i < shipFleet.length; i++) {
            var ship = shipFleet[i];
            if (!ship || !ship.primitive) {
                continue;
            }
            var selected = ship.index === shipSelectedIndex;
            var interest = isInterestShip(ship);
            var hasModel = !!shipModelEntities[String(ship.index)];
            var insideCircle = isCartesianInsideKoreaNmCircle(ship.position);
            var pixelSize = selected ? shipPointSelectedPixelSize
                : (interest ? shipPointInterestPixelSize : shipPointPixelSize);
            var color = insideCircle ? getKoreaNmCircleShipInsideColor()
                : (selected ? shipPointSelectedColor
                : (interest ? shipPointInterestColor : (hasModel ? shipPointNearColor : shipPointColor)));
            var outlineColor = selected ? Cesium.Color.WHITE : Cesium.Color.fromCssColorString("#062234");
            var outlineWidth = selected ? 2.0 : 1.0;
            applyShipTriangleMarkerImage(ship.primitive, getShipTriangleMarkerImage(color, outlineColor, outlineWidth));
            ship.primitive.scale = resolveShipTriangleMarkerScale(pixelSize);
            ship.primitive.rotation = 0.0;
            ship.primitive.alignedAxis = buildShipMarkerHeadingAlignedAxis(
                ship.primitive.position,
                resolveSampleShipMarkerHeadingRadians(ship)
            );
            ship.primitive.show = !hasModel || selected;
            if (ship.entity && ship.entity.model) {
                applyKoreaNmCircleModelStyle(ship.entity.model, insideCircle);
            }
        }
    }

    // 샘플 선박을 선택하고 필요하면 카메라를 해당 선박으로 이동한다.
    function selectShip(index, skipFlyTo) {
        if (index === null || index < 0 || index >= shipFleet.length) {
            return;
        }
        shipSelectedIndex = index;
        resetNonFocusedTrails();
        refreshShipModelEntities(true);
        renderAllShipTrails();
        if (!skipFlyTo) {
            moveToShip();
        }
        requestSceneRender();
    }

    // 선택/관심 대상이 아닌 선박 trail을 정리해 화면 부하를 줄인다.
    function resetNonFocusedTrails() {
        for (var i = 0; i < shipFleet.length; i++) {
            if (!shouldTrackShip(shipFleet[i])) {
                clearShipTrailEntitiesOnly(shipFleet[i]);
                shipFleet[i].trailPositions = [shipFleet[i].position];
            }
        }
    }

    // trail을 유지해야 하는 선박인지 판단한다.
    function shouldTrackShip(ship) {
        return !!ship && (ship.index === shipSelectedIndex || isInterestShip(ship));
    }

    // 관심 선박 index 목록에 포함되는지 확인한다.
    function isInterestShip(ship) {
        return !!ship && shipInterestIndexes[String(ship.index)] === true;
    }

    // 현재 활성화된 GLB model entity 수를 반환한다.
    function countShipModelEntities() {
        return countMapKeys(shipModelEntities);
    }

    // 객체 own property 개수를 세는 작은 공통 helper다.
    function countMapKeys(map) {
        var count = 0;
        for (var key in map) {
            if (map.hasOwnProperty(key)) {
                count++;
            }
        }
        return count;
    }

    // Cesium camera의 현재 world coordinate 위치를 가져온다.
    function getCameraPosition() {
        if (!viewer || !viewer.camera) {
            return null;
        }
        return viewer.camera.positionWC || viewer.camera.position || null;
    }

    // 샘플 선박 속도 모드를 일반/고속으로 전환한다.
    function toggleShipSpeedMode() {
        shipSpeedTestMode = !shipSpeedTestMode;
        alert("선박 속도 모드: x" + getShipSpeedMultiplier().toFixed(0));
    }

    // 현재 속도 모드에 맞는 배율을 반환한다.
    function getShipSpeedMultiplier() {
        return shipSpeedTestMode ? shipFastSpeedMultiplier : shipNormalSpeedMultiplier;
    }

    // 선박 기본 속도에 현재 속도 배율을 적용한다.
    function getShipSpeedMps(ship) {
        return ship.baseSpeedMps * getShipSpeedMultiplier();
    }

    // 샘플 선박 trail 표시 여부를 토글한다.
    function toggleShipTrail() {
        shipTrailVisible = !shipTrailVisible;
        renderAllShipTrails();
        updateShipModeUi();
        requestSceneRender();
    }

    // 선택 선박 또는 대표 선박 위치로 카메라를 이동한다.
    function moveToShip() {
        var ship = getSelectedShip() || getPrimaryShip();
        if (!viewer || !viewer.camera || !ship) {
            return;
        }
        var position = getShipCurrentPosition(ship);
        if (!position) {
            return;
        }
        flyToShipFocus(position, 18000.0);
    }

    // 지정 AIS 선박 위치로 카메라를 중앙 정렬한다.
    function moveToAisShip(vesselId) {
        var current = vesselId ? aisShipById[vesselId] : null;
        if (!current || !current.position) {
            return;
        }
        flyToShipFocus(current.position, 18000.0);
    }

    // 선박 위치 자체가 화면 중심에 오도록 Cesium bounding sphere 기준으로 이동한다.
    function flyToShipFocus(position, rangeMeters) {
        if (!viewer || !viewer.camera || !position) {
            return;
        }
        var range = Math.max(2500.0, rangeMeters || 18000.0);
        try {
            if (viewer.camera.flyToBoundingSphere && Cesium.BoundingSphere && Cesium.HeadingPitchRange) {
                viewer.camera.flyToBoundingSphere(
                    new Cesium.BoundingSphere(position, 700.0),
                    {
                        offset: new Cesium.HeadingPitchRange(
                            Cesium.Math.toRadians(0),
                            Cesium.Math.toRadians(-58),
                            range
                        ),
                        duration: 1.2
                    }
                );
                return;
            }
        } catch (e) {
            console.warn("ship focus flyToBoundingSphere failed", e);
        }
        viewer.camera.flyTo({
            destination: offsetCartesianByLonLat(position, 0, 0, range),
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(-70),
                roll: 0
            },
            duration: 1.2
        });
    }

    // 샘플 선박 목록의 첫 번째 선박을 대표 선박으로 반환한다.
    function getPrimaryShip() {
        return shipFleet.length ? shipFleet[0] : null;
    }

    // 현재 선택된 샘플 선박 상태를 반환한다.
    function getSelectedShip() {
        return shipSelectedIndex !== null && shipFleet[shipSelectedIndex] ? shipFleet[shipSelectedIndex] : null;
    }

    // 선박 entity 또는 상태 객체에서 현재 Cesium 위치를 가져온다.
    function getShipCurrentPosition(ship) {
        if (!ship) {
            return null;
        }
        if (ship.entity && ship.entity.position && typeof ship.entity.position.getValue === "function") {
            return ship.entity.position.getValue(Cesium.JulianDate.now());
        }
        return ship.position;
    }

    // Cartesian 좌표를 경위도로 바꾼 뒤 지정 offset과 높이를 적용한다.
    function offsetCartesianByLonLat(cartesian, offsetLon, offsetLat, height) {
        var cartographic = Cesium.Cartographic.fromCartesian(cartesian);
        return Cesium.Cartesian3.fromDegrees(
            Cesium.Math.toDegrees(cartographic.longitude) + offsetLon,
            Cesium.Math.toDegrees(cartographic.latitude) + offsetLat,
            height
        );
    }

    // 두 경위도 점 사이의 근사 거리(m)를 빠르게 계산한다.
    function approximateDistanceMeters(a, b) {
        var latRad = Cesium.Math.toRadians((a.lat + b.lat) / 2.0);
        var metersPerDegLat = 111132.0;
        var metersPerDegLon = 111320.0 * Math.cos(latRad);
        var dx = (b.lon - a.lon) * metersPerDegLon;
        var dy = (b.lat - a.lat) * metersPerDegLat;
        return Math.sqrt(dx * dx + dy * dy);
    }

    // 항로 두 지점 사이의 진행 heading을 라디안으로 계산한다.
    function computeRouteHeadingRadians(from, to) {
        var lon1 = Cesium.Math.toRadians(from.lon);
        var lat1 = Cesium.Math.toRadians(from.lat);
        var lon2 = Cesium.Math.toRadians(to.lon);
        var lat2 = Cesium.Math.toRadians(to.lat);
        var y = Math.sin(lon2 - lon1) * Math.cos(lat2);
        var x = Math.cos(lat1) * Math.sin(lat2)
            - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1);
        return Math.atan2(y, x);
    }

    // heading/roll 값을 Cesium HeadingPitchRoll quaternion으로 변환한다.
    function buildShipOrientationFromHeading(position, heading, roll) {
        return Cesium.Transforms.headingPitchRollQuaternion(
            position,
            new Cesium.HeadingPitchRoll(heading, 0, roll)
        );
    }

    // 현재 각도를 목표 각도 쪽으로 최대 step만큼 부드럽게 이동한다.
    function approachAngle(current, target, maxStep) {
        var delta = shortestAngleDifference(current, target);
        if (Math.abs(delta) <= maxStep) {
            return normalizeAngle(target);
        }
        return normalizeAngle(current + (delta > 0 ? maxStep : -maxStep));
    }

    // 두 각도 사이의 최단 회전 차이를 계산한다.
    function shortestAngleDifference(current, target) {
        var delta = normalizeAngle(target) - normalizeAngle(current);
        while (delta > Math.PI) {
            delta -= Math.PI * 2.0;
        }
        while (delta < -Math.PI) {
            delta += Math.PI * 2.0;
        }
        return delta;
    }

    // 각도를 0~2π 범위로 정규화한다.
    function normalizeAngle(angle) {
        var twoPi = Math.PI * 2.0;
        angle = angle % twoPi;
        return angle < 0 ? angle + twoPi : angle;
    }

    // 각도를 0~360도 범위로 정규화한다.
    function normalizeDegrees(value) {
        var normalized = value % 360.0;
        return normalized < 0 ? normalized + 360.0 : normalized;
    }

    // Date 객체를 HH:mm:ss 형식 문자열로 바꾼다.
    function formatClock(date) {
        if (!date) {
            return "-";
        }
        var hh = twoDigit(date.getHours());
        var mm = twoDigit(date.getMinutes());
        var ss = twoDigit(date.getSeconds());
        return hh + ":" + mm + ":" + ss;
    }

    // 한 자리 숫자를 두 자리 문자열로 보정한다.
    function twoDigit(value) {
        return value < 10 ? "0" + value : String(value);
    }

    // 선박 번호를 4자리 문자열로 포맷한다.
    function formatShipNo(value) {
        var text = String(value);
        while (text.length < 4) {
            text = "0" + text;
        }
        return text;
    }

    // a와 b 사이를 t 비율로 선형 보간한다.
    function interpolateNumber(a, b, t) {
        return a + (b - a) * t;
    }

    /**************************************************************************
     * Ship prototype and AIS vessel layers END
     **************************************************************************/
