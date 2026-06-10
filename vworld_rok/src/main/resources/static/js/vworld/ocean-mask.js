/**************************************************************************
     * VWorld/Cesium bootstrap and global sea-mask layer START
     **************************************************************************/

    // Web Mercator 배경지도가 북극(약 85°N) 위에 그리는 흰 얼음/극점 캡을 가리는 imagery layer.
    var northPoleIceCoverLayer = null;
    var NORTH_POLE_COVER_SOUTH_LAT = 84.5;
    var NORTH_POLE_COVER_COLOR = '#0D2137';

    // VWorld WebGL 지도를 생성하고 초기 카메라 위치를 대한민국 주변으로 잡는다.
    function initMap() {
        var initPosition = new vw.CameraPosition(
            new vw.CoordZ(127.8, 36.2, 450000),
            new vw.Direction(-45, -90, 0)
        );
        map = new vw.Map();
        map.setOption({
            mapId: "vmap",
            initPosition: initPosition,
            logo: true,
            navigation: true
        });
        map.setMapId("vmap");
        map.setInitPosition(initPosition);
        map.start();
    }

    // VWorld가 Cesium viewer를 준비한 뒤 실행되는 진입점이다.
    vw.ws3dInitCallBack = function () {
        setupControlDrawer();
        viewer = ws3d.viewer;
        if (viewer && viewer.scene) {
            viewer.scene.debugShowFramesPerSecond = false;
        }
        disableDefaultDoubleClickZoom();
        setupKoreaNmCircleCameraVisibility();
        configureGlobePolarFill();
        applyNorthPoleIceCover();
        console.log("index: viewer ready, applying Natural Earth global ocean mask");
        setTimeout(function () {
            applyGlobalOceanMask();
            if (typeof applyPohangTssLayer === "function") {
                applyPohangTssLayer(true);
            }
            if (typeof applyYeongilExitTssLayer === "function") {
                applyYeongilExitTssLayer(false);
            }
            if (typeof applyYeongilEntryRoute === "function") {
                applyYeongilEntryRoute(false);
            }
            if (typeof applyYeongilHarborExitRoute === "function") {
                applyYeongilHarborExitRoute(false);
            }
            if (typeof applyYeongilExitSafeRoute === "function") {
                applyYeongilExitSafeRoute(false);
            }
            if (typeof applyYeongilWaitingZone === "function") {
                applyYeongilWaitingZone(false);
            }
            if (typeof applyYeongilSafeZone === "function") {
                applyYeongilSafeZone(false);
            }
            if (typeof applyYeongilBerthZones === "function") {
                applyYeongilBerthZones(false);
            }
            // 초기 화면 성능 정리:
            // 샘플 선박 1만대, 북극항로, 대한민국 1000NM 반경은 수동 ON 대상으로 남기고 자동 생성은 하지 않는다.
            if (typeof updateArcticRouteUi === "function") {
                updateArcticRouteUi();
            }
            if (typeof updateKoreaNmCircleUi === "function") {
                updateKoreaNmCircleUi();
            }
            if (typeof updateShipModeUi === "function") {
                updateShipModeUi();
            }
        }, 1200);
    };

    // baseColor만으로는 VWorld 위성 타일(흰 북극 얼음)을 덮지 못한다. 극지 미표시 구간 색만 맞춘다.
    function configureGlobePolarFill() {
        if (!viewer || !viewer.scene || !viewer.scene.globe || !Cesium.Color) {
            return;
        }
        var ocean = Cesium.Color.fromCssColorString(NORTH_POLE_COVER_COLOR);
        viewer.scene.globe.baseColor = ocean;
        if (viewer.scene.globe.undergroundColor !== undefined) {
            viewer.scene.globe.undergroundColor = ocean;
        }
    }

    function buildNorthPoleCoverDataUrl() {
        var canvas = document.createElement('canvas');
        canvas.width = 4;
        canvas.height = 4;
        var ctx = canvas.getContext('2d');
        if (!ctx) {
            return null;
        }
        ctx.fillStyle = NORTH_POLE_COVER_COLOR;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/png');
    }

    // 북극 85°N 이상 배경지도 흰 원판을 해양 마스크 색 단색 타일로 덮는다.
    function applyNorthPoleIceCover() {
        if (!viewer || !viewer.imageryLayers || !Cesium.SingleTileImageryProvider) {
            return;
        }
        var dataUrl = buildNorthPoleCoverDataUrl();
        if (!dataUrl) {
            return;
        }

        if (northPoleIceCoverLayer) {
            try {
                viewer.imageryLayers.remove(northPoleIceCoverLayer, false);
            } catch (ignoreRemove) {
            }
            northPoleIceCoverLayer = null;
        }

        try {
            var provider = new Cesium.SingleTileImageryProvider({
                url: dataUrl,
                rectangle: Cesium.Rectangle.fromDegrees(-180.0, NORTH_POLE_COVER_SOUTH_LAT, 180.0, 90.0)
            });
            northPoleIceCoverLayer = viewer.imageryLayers.addImageryProvider(provider);
            northPoleIceCoverLayer.alpha = 1.0;
            northPoleIceCoverLayer.show = true;
            restackSeaImageryLayers();
            requestSceneRender();
        } catch (e) {
            console.warn('north pole ice cover apply failed', e);
        }
    }

    // 바다 마스크/한국 반경 레이어는 북극 덮개 위에 유지한다.
    function restackSeaImageryLayers() {
        if (!viewer || !viewer.imageryLayers || !viewer.imageryLayers.raiseToTop) {
            return;
        }
        if (northPoleIceCoverLayer) {
            viewer.imageryLayers.raiseToTop(northPoleIceCoverLayer);
        }
        if (globalOceanMaskLayer) {
            viewer.imageryLayers.raiseToTop(globalOceanMaskLayer);
        }
        if (koreaOceanRadiusLayer) {
            viewer.imageryLayers.raiseToTop(koreaOceanRadiusLayer);
        }
    }

    // 현재 Cesium imagery layer에 올라간 전역 해양 마스크를 제거한다.
    function removeGlobalOceanMask() {
        if (viewer && globalOceanMaskLayer) {
            try {
                viewer.imageryLayers.remove(globalOceanMaskLayer, false);
            } catch (e) {
                console.warn(e);
            }
            globalOceanMaskLayer = null;
        }
        if (viewer && viewer.scene && viewer.scene.requestRender) {
            viewer.scene.requestRender();
        }
        updateShipModeUi();
    }

    // 백엔드 debug 정보가 없을 때 사용할 기본 sea-mask 표시 범위를 만든다.
    function buildGlobalOceanMaskFallbackRectangle() {
        return Cesium.Rectangle.fromDegrees(
            GLOBAL_OCEAN_MASK_FALLBACK_WEST,
            GLOBAL_OCEAN_MASK_FALLBACK_SOUTH,
            GLOBAL_OCEAN_MASK_FALLBACK_EAST,
            GLOBAL_OCEAN_MASK_FALLBACK_NORTH
        );
    }

    // 백엔드 PNG XYZ 타일 API를 Cesium imagery layer로 연결한다.
    function createGlobalOceanMaskLayer(rectangle) {
        var options = {
            url: GLOBAL_OCEAN_MASK_TILE_URL,
            minimumLevel: GLOBAL_OCEAN_MASK_MIN_Z,
            maximumLevel: GLOBAL_OCEAN_MASK_MAX_Z,
            hasAlphaChannel: true,
            enablePickFeatures: false
        };
        if (rectangle) {
            options.rectangle = rectangle;
        }

        var provider = new Cesium.UrlTemplateImageryProvider(options); // 백엔드 PNG 타일 API를 Cesium imagery layer로 연결
        globalOceanMaskLayer = viewer.imageryLayers.addImageryProvider(provider); // 지도 위에 이미지 타일 레이어 추가.

        globalOceanMaskLayer.alpha = GLOBAL_OCEAN_MASK_ALPHA;
        globalOceanMaskLayer.show = true;
        try {
            if (Cesium.TextureMinificationFilter && globalOceanMaskLayer.minificationFilter !== undefined) {
                globalOceanMaskLayer.minificationFilter = Cesium.TextureMinificationFilter.NEAREST;
            }
            if (Cesium.TextureMagnificationFilter && globalOceanMaskLayer.magnificationFilter !== undefined) {
                globalOceanMaskLayer.magnificationFilter = Cesium.TextureMagnificationFilter.NEAREST;
            }
        } catch (ignoreF) {
        }
        restackSeaImageryLayers();
        if (viewer.scene && viewer.scene.requestRender) {
            viewer.scene.requestRender();
        }
        updateShipModeUi();
        console.log("global ocean mask layer applied:", GLOBAL_OCEAN_MASK_TILE_URL);
    }

    // 백엔드 debug bbox를 읽어 전역 해양 마스크 레이어를 Cesium에 적용한다.
    function applyGlobalOceanMask() {
        if (!viewer) {
            alert("viewer 초기화 대기 중");
            return;
        }
        removeGlobalOceanMask();

        fetch(GLOBAL_OCEAN_MASK_DEBUG_URL)
            .then(function (res) { return res.json(); })
            .then(function (json) {
                var ll = json.loadedEnvelopeLonLat;
                if (ll) {
                    createGlobalOceanMaskLayer(Cesium.Rectangle.fromDegrees(
                        ll.minLon,
                        ll.minLat,
                        ll.maxLon,
                        ll.maxLat
                    ));
                    return;
                }
                createGlobalOceanMaskLayer(buildGlobalOceanMaskFallbackRectangle());
            })
            .catch(function () {
                try {
                    createGlobalOceanMaskLayer(buildGlobalOceanMaskFallbackRectangle());
                } catch (e) {
                    console.error(e);
                    alert("전역 해양 마스크 적용 실패. 서버 기동 및 /api/global-ocean-tiles/sea_mask/... 확인");
                }
            });
    }

    // 전역 해양 마스크 백엔드의 준비 상태와 CRS 정보를 확인한다.
    function checkGlobalOceanMaskDebug() {
        fetch(GLOBAL_OCEAN_MASK_DEBUG_URL)
            .then(function (res) { return res.json(); })
            .then(function (json) {
                console.log("global ocean mask debug:", json);
                alert("ready=" + json.ready
                    + "\nsource=" + json.source
                    + "\nmanifest=" + json.chunksManifest
                    + "\nresolvedInputCrs=" + json.resolvedInputCrs);
            })
            .catch(function (e) {
                console.error(e);
                alert("디버그 조회 실패: " + GLOBAL_OCEAN_MASK_DEBUG_URL);
            });
    }

    // 백엔드가 알려준 sea-mask 전체 데이터 영역 중심으로 카메라를 이동한다.
    function moveToGlobalOceanMaskBounds() {
        fetch(GLOBAL_OCEAN_MASK_DEBUG_URL)
            .then(function (res) { return res.json(); })
            .then(function (json) {
                var ll = json.loadedEnvelopeLonLat;
                if (!ll) {
                    alert("loadedEnvelopeLonLat가 없습니다. 먼저 마스크 상태 확인으로 CRS를 점검하세요.");
                    return;
                }
                var cx = (ll.minLon + ll.maxLon) / 2.0;
                var cy = (ll.minLat + ll.maxLat) / 2.0;
                if (viewer && viewer.camera && viewer.camera.flyTo) {
                    viewer.camera.flyTo({
                        destination: Cesium.Cartesian3.fromDegrees(cx, cy, 180000),
                        duration: 1.2
                    });
                }
            })
            .catch(function (e) {
                console.error(e);
                alert("데이터 영역 조회 실패: " + GLOBAL_OCEAN_MASK_DEBUG_URL);
            });
    }

    function removeKoreaOceanRadiusMask() {
        if (viewer && koreaOceanRadiusLayer) {
            try {
                viewer.imageryLayers.remove(koreaOceanRadiusLayer, false);
            } catch (e) {
                console.warn(e);
            }
            koreaOceanRadiusLayer = null;
        }
        requestSceneRender();
        if (typeof updateKoreaNmCircleUi === "function") {
            updateKoreaNmCircleUi();
        }
        updateShipModeUi();
    }

    function applyKoreaOceanRadiusMask() {
        if (!viewer) {
            alert("viewer 초기화 대기 중");
            return;
        }
        if (koreaNmCircleVisible && typeof removeKoreaNmCircle === "function") {
            removeKoreaNmCircle();
        }
        removeKoreaOceanRadiusMask();
        createKoreaOceanRadiusMaskLayer(buildKoreaOceanRadiusRectangle());
        refreshKoreaNmCircleShipHighlights();
    }

    function createKoreaOceanRadiusMaskLayer(rectangle) {
        var options = {
            url: buildKoreaOceanRadiusTileUrl(),
            minimumLevel: KOREA_OCEAN_RADIUS_MIN_Z,
            maximumLevel: KOREA_OCEAN_RADIUS_MAX_Z,
            hasAlphaChannel: true,
            enablePickFeatures: false
        };
        if (rectangle) {
            options.rectangle = rectangle;
        }

        var provider = new Cesium.UrlTemplateImageryProvider(options);
        koreaOceanRadiusLayer = viewer.imageryLayers.addImageryProvider(provider);
        koreaOceanRadiusLayer.alpha = readClampedNumber(
            "koreaOceanRadiusAlpha",
            KOREA_NM_CIRCLE_DEFAULT_ALPHA,
            0.05,
            0.75
        );
        koreaOceanRadiusLayer.show = true;
        try {
            if (Cesium.TextureMinificationFilter && koreaOceanRadiusLayer.minificationFilter !== undefined) {
                koreaOceanRadiusLayer.minificationFilter = Cesium.TextureMinificationFilter.NEAREST;
            }
            if (Cesium.TextureMagnificationFilter && koreaOceanRadiusLayer.magnificationFilter !== undefined) {
                koreaOceanRadiusLayer.magnificationFilter = Cesium.TextureMagnificationFilter.NEAREST;
            }
        } catch (ignoreF) {
        }
        restackSeaImageryLayers();
        requestSceneRender();
        if (typeof updateKoreaNmCircleUi === "function") {
            updateKoreaNmCircleUi();
        }
        updateShipModeUi();
        console.log("korea ocean radius mask layer applied:", options.url);
    }

    function buildKoreaOceanRadiusTileUrl() {
        var radiusNm = getKoreaOceanRadiusNm();
        if (radiusNm <= 0) {
            radiusNm = KOREA_NM_CIRCLE_DEFAULT_RADIUS_NM;
        }
        var color = readCssColor("koreaOceanRadiusColor", "#22e6a8").replace("#", "");
        return KOREA_OCEAN_RADIUS_TILE_URL
            + "?radiusNm=" + encodeURIComponent(radiusNm)
            + "&color=" + encodeURIComponent(color)
            + "&v=" + encodeURIComponent(Math.round(radiusNm * 10) + "_" + color);
    }

    function buildKoreaOceanRadiusRectangle() {
        var radiusNm = getKoreaOceanRadiusNm();
        var radiusMeters = Math.max(1.0, radiusNm) * NAUTICAL_MILE_METERS;
        if (typeof computeDestinationLonLat !== "function") {
            return Cesium.Rectangle.fromDegrees(105.0, 18.0, 150.0, 55.0);
        }

        var north = computeDestinationLonLat(KOREA_NM_CIRCLE_CENTER.lon, KOREA_NM_CIRCLE_CENTER.lat, 0, radiusMeters);
        var east = computeDestinationLonLat(KOREA_NM_CIRCLE_CENTER.lon, KOREA_NM_CIRCLE_CENTER.lat, 90, radiusMeters);
        var south = computeDestinationLonLat(KOREA_NM_CIRCLE_CENTER.lon, KOREA_NM_CIRCLE_CENTER.lat, 180, radiusMeters);
        var west = computeDestinationLonLat(KOREA_NM_CIRCLE_CENTER.lon, KOREA_NM_CIRCLE_CENTER.lat, 270, radiusMeters);
        return Cesium.Rectangle.fromDegrees(
            Math.max(-180.0, west.lon - 1.0),
            Math.max(-85.0, south.lat - 1.0),
            Math.min(180.0, east.lon + 1.0),
            Math.min(85.0, north.lat + 1.0)
        );
    }

    function redrawKoreaOceanRadiusMaskFromInputs() {
        if (!koreaOceanRadiusLayer) {
            return;
        }
        applyKoreaOceanRadiusMask();
    }

    function moveToKoreaOceanRadiusMask() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!koreaOceanRadiusLayer) {
            applyKoreaOceanRadiusMask();
        }
        var radiusNm = getKoreaOceanRadiusNm();
        var radiusMeters = Math.max(1.0, radiusNm) * NAUTICAL_MILE_METERS;
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(
                KOREA_NM_CIRCLE_CENTER.lon,
                KOREA_NM_CIRCLE_CENTER.lat,
                Math.max(3200000.0, radiusMeters * 2.45)
            ),
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(-88),
                roll: 0
            },
            duration: 1.4
        });
    }

    /**************************************************************************
     * VWorld/Cesium bootstrap and global sea-mask layer END
     **************************************************************************/
