/**************************************************************************
 * YEONGIL BERTH STATIC SHIP LAYER START
 * - 제1~4구역의 선적/선박 규모 시나리오를 직관적으로 보여주는 배경용 정박 선박
 * - Cruiseship.glb: 경량/우선·소형/중형처럼 순한 실루엣
 * - ship1.glb: 중량/일반·대형/중량처럼 작업선/화물선 느낌
 * - 상태/상수: app-state.js YEONGIL BERTH STATIC SHIP STATE 블록
 **************************************************************************/

    var YEONGIL_BERTH_STATIC_SHIP_DEFINITIONS = [
        {
            id: "zone1-priority-small",
            zoneId: "zone1",
            name: "제1구역 경량 우선 정박선",
            modelType: "cruise",
            lon: 129.43296,
            lat: 36.11308,
            heading: 89.0,
            scale: 0.28,
            minimumPixelSize: 8,
            maximumScale: 18
        },
        {
            id: "zone2-small-medium-a",
            zoneId: "zone2",
            name: "제2구역 소형 정박선",
            modelType: "cruise",
            lon: 129.43153,
            lat: 36.11220,
            heading: 88.0,
            scale: 0.24,
            minimumPixelSize: 7,
            maximumScale: 16
        },
        {
            id: "zone2-small-medium-b",
            zoneId: "zone2",
            name: "제2구역 중형 작업선",
            modelType: "cargo",
            lon: 129.43162,
            lat: 36.11166,
            heading: 88.0,
            scale: 0.34,
            minimumPixelSize: 8,
            maximumScale: 18
        },
        {
            id: "zone3-medium-general-a",
            zoneId: "zone3",
            name: "제3구역 중량 일반 화물선",
            modelType: "cargo",
            lon: 129.43295,
            lat: 36.11073,
            heading: 89.0,
            scale: 0.46,
            minimumPixelSize: 9,
            maximumScale: 21
        },
        {
            id: "zone3-medium-general-b",
            zoneId: "zone3",
            name: "제3구역 일반 지원선",
            modelType: "cruise",
            lon: 129.43386,
            lat: 36.11068,
            heading: 89.0,
            scale: 0.30,
            minimumPixelSize: 8,
            maximumScale: 18
        },
        {
            id: "zone4-heavy-large-a",
            zoneId: "zone4",
            name: "제4구역 대형 중량 화물선",
            modelType: "cargo",
            lon: 129.43642,
            lat: 36.11074,
            heading: 89.0,
            scale: 0.60,
            minimumPixelSize: 10,
            maximumScale: 24
        },
        {
            id: "zone4-heavy-large-b",
            zoneId: "zone4",
            name: "제4구역 대형 보급선",
            modelType: "cargo",
            lon: 129.43810,
            lat: 36.11067,
            heading: 89.0,
            scale: 0.54,
            minimumPixelSize: 9,
            maximumScale: 22
        }
    ];

    function registerYeongilBerthStaticTrackable(ship, entity) {
        if (typeof registerYeongilTrackable !== "function" || !ship || !entity) {
            return;
        }
        registerYeongilTrackable({
            id: "yeongil-berth-static-ship-" + ship.id,
            objectType: "ship",
            category: "berthStatic",
            label: ship.name,
            vesselType: ship.modelType === "cargo" ? "cargo" : "passenger",
            includeInStats: true,
            entity: entity,
            getPosition: function () {
                return getYeongilTrackableEntityPosition(entity);
            },
            isVisible: function () {
                return !!entity && entity.show !== false && yeongilBerthStaticShipsVisible;
            },
            cargoItems: buildYeongilBerthStaticCargoItems(ship),
            metadata: {
                zoneId: ship.zoneId,
                scenario: "berth-background"
            },
            popupFields: [
                ["접안 구역", ship.zoneId || "-"]
            ]
        });
    }

    function unregisterYeongilBerthStaticTrackables() {
        if (typeof unregisterYeongilTrackablesByPrefix === "function") {
            unregisterYeongilTrackablesByPrefix("yeongil-berth-static-ship-");
        }
    }

    // Berth Zones ON과 함께 호출되는 배경 선박 생성 진입점
    function applyYeongilBerthStaticShips(requestRender) {
        if (!viewer || !viewer.entities) {
            return;
        }

        removeYeongilBerthStaticShips(false);
        for (var i = 0; i < YEONGIL_BERTH_STATIC_SHIP_DEFINITIONS.length; i++) {
            addYeongilBerthStaticShip(YEONGIL_BERTH_STATIC_SHIP_DEFINITIONS[i]);
        }
        yeongilBerthStaticShipsVisible = yeongilBerthStaticShipEntities.length > 0;
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    // Berth Zones OFF와 함께 호출되는 배경 선박 제거 진입점
    function removeYeongilBerthStaticShips(requestRender) {
        unregisterYeongilBerthStaticTrackables();
        if (viewer && viewer.entities) {
            for (var i = 0; i < yeongilBerthStaticShipEntities.length; i++) {
                try {
                    viewer.entities.remove(yeongilBerthStaticShipEntities[i]);
                } catch (e) {
                    console.warn("Yeongil berth static ship remove failed", e);
                }
            }
        }
        yeongilBerthStaticShipEntities = [];
        yeongilBerthStaticShipsVisible = false;
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    // 개별 정박 선박 model entity 생성
    function addYeongilBerthStaticShip(ship) {
        var modelUrl = resolveYeongilBerthStaticShipModelUrl(ship.modelType);
        if (!modelUrl) {
            return;
        }

        var position = Cesium.Cartesian3.fromDegrees(
            ship.lon,
            ship.lat,
            YEONGIL_BERTH_STATIC_SHIP_HEIGHT_METERS
        );
        var entity = viewer.entities.add({
            id: "yeongil-berth-static-ship-" + ship.id,
            name: ship.name,
            position: position,
            orientation: buildYeongilBerthStaticShipOrientation(position, ship.heading),
            model: {
                uri: modelUrl,
                scale: ship.scale,
                minimumPixelSize: ship.minimumPixelSize || YEONGIL_BERTH_STATIC_SHIP_MINIMUM_PIXEL_SIZE,
                maximumScale: ship.maximumScale || YEONGIL_BERTH_STATIC_SHIP_MAXIMUM_SCALE,
                runAnimations: false,
                silhouetteColor: Cesium.Color.fromCssColorString("#071624").withAlpha(0.38),
                silhouetteSize: 0.7,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 32000.0)
            },
            properties: {
                yeongilScenarioLayer: "berth-static-ship",
                zoneId: ship.zoneId,
                modelType: ship.modelType,
                trackableId: "yeongil-berth-static-ship-" + ship.id,
                trackableType: "ship",
                trackableCategory: "berthStatic"
            }
        });
        registerYeongilBerthStaticTrackable(ship, entity);
        yeongilBerthStaticShipEntities.push(entity);
    }

    // 모델 성격별 URL 선택
    function resolveYeongilBerthStaticShipModelUrl(modelType) {
        if (modelType === "cargo") {
            return SHIP1_MODEL_URL;
        }
        return SHIP_MODEL_URL;
    }

    // 선석 장축 heading에 GLB 원본 방향 보정값을 더해 실제 항만 방향에 맞춘다.
    function buildYeongilBerthStaticShipOrientation(position, headingDegrees) {
        var headingOffset = typeof shipModelHeadingOffsetRadians === "number"
            ? shipModelHeadingOffsetRadians
            : Cesium.Math.toRadians(270.0);
        var heading = Cesium.Math.toRadians(headingDegrees || 0.0) + headingOffset;
        return Cesium.Transforms.headingPitchRollQuaternion(
            position,
            new Cesium.HeadingPitchRoll(heading, 0.0, 0.0)
        );
    }

/**************************************************************************
 * YEONGIL BERTH STATIC SHIP LAYER END
 **************************************************************************/
