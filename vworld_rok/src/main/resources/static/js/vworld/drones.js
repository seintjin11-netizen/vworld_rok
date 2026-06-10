/**************************************************************************
 * DRONE LAYER START
 * Arctic drone prototype kept isolated from ship, route, and ocean-mask code.
 **************************************************************************/
(function (global) {
    "use strict";

    var DRONE_MODEL_URL = VWORLD_APP_CONFIG.droneModelUrl || (VWORLD_APP_CONFIG.contextPath || "") + "/drone.glb";
    var DRONE_COUNT = 10;
    var DRONE_BOOT_DELAY_MS = 1800;
    var DRONE_RENDER_INTERVAL_MS = 100;
    var DRONE_FOCUS_RANGE_METERS = 3600.0;
    var DRONE_FOCUS_PITCH_DEGREES = -22.0;
    var DRONE_MODEL_HEADING_OFFSET_RADIANS = 0.0; // GLB nose direction correction point. Change only if the model faces sideways.

    var arcticDroneEntities = []; // 드론 3D 객체 자체를 담는 배열
    var arcticDroneSpecs = []; // 드론의 논리적 데이터를 담는 배열
    var arcticDronePickHandler = null;
    var arcticDroneSelectedId = null;
    var arcticDroneFollowId = null;
    var arcticDroneFollowToken = 0;
    var arcticDroneAnimationStartedAt = 0;
    var arcticDroneRenderTimer = null;
    var arcticDroneMouseReleaseInstalled = false;

    // Base points are intentionally spread across the central Arctic Ocean.
    var ARCTIC_DRONE_BASE_POINTS = [
        { lon: -32.0, lat: 82.4 },
        { lon: 4.0, lat: 83.6 },
        { lon: 39.0, lat: 82.8 },
        { lon: 76.0, lat: 81.6 },
        { lon: 116.0, lat: 80.7 },
        { lon: 154.0, lat: 77.8 },
        { lon: -162.0, lat: 76.2 },
        { lon: -122.0, lat: 78.4 },
        { lon: -82.0, lat: 80.1 },
        { lon: -52.0, lat: 84.1 }
    ];

    function installArcticDroneBootstrap() {
        if (!global.vw) {
            return;
        }
        var previousCallback = global.vw.ws3dInitCallBack;
        global.vw.ws3dInitCallBack = function () {
            if (typeof previousCallback === "function") {
                previousCallback.apply(this, arguments);
            }
            setTimeout(function () {
                startArcticDronePrototype();
            }, DRONE_BOOT_DELAY_MS);
        };
    }

    function startArcticDronePrototype() {
        if (!viewer || !viewer.entities || typeof Cesium === "undefined" || arcticDroneEntities.length) {
            return;
        }
        arcticDroneAnimationStartedAt = Date.now();
        arcticDroneSpecs = buildArcticDroneSpecs();
        for (var i = 0; i < arcticDroneSpecs.length; i++) {
        	/*
        	 *  arcticDroneEntities(드론 3D 객체를 담는 배열)에다가 createArcticDroneEntity로 객체를 개별적으로 생성하는데,
        	 *  arcticDroneSpecs 배열에 담겨진 드론의 개별 데이터를 가지고 생성 한 뒤 , 객체를 담는 배열에  push 하라는 의미. 
        	 */ 
        	
            arcticDroneEntities.push(createArcticDroneEntity(arcticDroneSpecs[i]));
        }
        ensureArcticDronePickingHandler();
        ensureArcticDroneMouseReleaseHandler();
        startArcticDroneAnimationLoop();
        updateArcticDroneEntities();
        requestSceneRender();
    }

    function stopArcticDronePrototype() {
        stopArcticDroneAnimationLoop();
        releaseArcticDroneCameraFollow();
        unregisterArcticDroneTrackables();
        if (viewer && viewer.entities) {
            for (var i = 0; i < arcticDroneEntities.length; i++) {
                try {
                    viewer.entities.remove(arcticDroneEntities[i]);
                } catch (e) {
                    console.warn("drone remove failed", e);
                }
            }
        }
        arcticDroneEntities = [];
        arcticDroneSpecs = [];
        arcticDroneSelectedId = null;
        requestSceneRender();
    }

    // 드론의 논리적 데이터 생성 함수
    function buildArcticDroneSpecs() {
        var specs = [];
        for (var i = 0; i < DRONE_COUNT; i++) {
            var seed = createDeterministicRandom(4100 + i * 97);
            var base = ARCTIC_DRONE_BASE_POINTS[i % ARCTIC_DRONE_BASE_POINTS.length];
            var baseLon = normalizeLongitudeDegrees(base.lon + randomBetween(seed, -2.4, 2.4));
            var baseLat = clampNumber(base.lat + randomBetween(seed, -0.9, 0.9), 74.5, 85.8);
            specs.push({
                id: "arctic-drone-" + (i + 1),
                name: "ARCTIC DRONE " + padNumber(i + 1, 2),
                baseLon: baseLon,
                baseLat: baseLat,
                baseHeight: randomBetween(seed, 4500.0, 12500.0),
                scale: randomBetween(seed, 18.0, 34.0),
                patrolLengthDegrees: randomBetween(seed, 0.55, 1.45),
                patrolBearingRadians: randomBetween(seed, 0.0, Math.PI * 2.0),
                patrolSpeed: randomBetween(seed, 0.010, 0.022),
                phase: randomBetween(seed, 0.0, Math.PI * 2.0),
                colorBlend: randomBetween(seed, 0.06, 0.16),
                currentPosition: null,
                currentHeading: 0.0,
                entity: null
            });
        }
        return specs;
    }

    function createArcticDroneEntity(spec) {
        var position = computeArcticDronePosition(spec, 0.0);
        var orientation = computeArcticDroneOrientation(spec, position, 0.0);
        var entity = viewer.entities.add({
            id: spec.id,
            name: spec.name,
            position: position,
            orientation: orientation,
            model: {
                uri: DRONE_MODEL_URL,
                scale: spec.scale,
                minimumPixelSize: 62,
                maximumScale: 420,
                runAnimations: true,
                color: Cesium.Color.WHITE.withAlpha(0.96),
                colorBlendMode: Cesium.ColorBlendMode.MIX,
                colorBlendAmount: spec.colorBlend
            },
            point: {
                pixelSize: 10,
                color: Cesium.Color.fromCssColorString("#00e5ff").withAlpha(0.96),
                outlineColor: Cesium.Color.WHITE.withAlpha(0.95),
                outlineWidth: 2,
                disableDepthTestDistance: 0.0,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 8000000.0)
            },
            label: {
                show: true,
                text: spec.name,
                font: "13px sans-serif",
                fillColor: Cesium.Color.fromCssColorString("#7eeeff"),
                outlineColor: Cesium.Color.fromCssColorString("#061826"),
                outlineWidth: 3,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                pixelOffset: new Cesium.Cartesian2(0, -46),
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 5000000.0)
            }
        });
        entity.arcticDroneId = spec.id;
        entity.properties = entity.properties || {};
        entity.properties.trackableId = spec.id;
        entity.properties.trackableType = "drone";
        entity.properties.trackableCategory = "drone";
        spec.entity = entity;
        spec.currentPosition = position;
        registerArcticDroneTrackable(spec, entity);
        return entity;
    }

    function registerArcticDroneTrackable(spec, entity) {
        if (typeof registerYeongilTrackable !== "function" || !spec || !entity) {
            return;
        }
        registerYeongilTrackable({
            id: spec.id,
            objectType: "drone",
            category: "drone",
            label: spec.name,
            vesselType: "unknown",
            includeInStats: true,
            entity: entity,
            getPosition: function () {
                return spec.currentPosition || getYeongilTrackableEntityPosition(entity);
            },
            isVisible: function () {
                return !!entity && entity.show !== false && arcticDroneEntities.length > 0;
            },
            cargoItems: [],
            metadata: {
                mission: "북극 정찰/감시",
                patrolLengthDegrees: spec.patrolLengthDegrees
            },
            popupFields: [
                ["패트롤 속도", spec.patrolSpeed ? spec.patrolSpeed.toFixed(3) : "-"]
            ]
        });
    }

    function unregisterArcticDroneTrackables() {
        if (typeof unregisterYeongilTrackablesByPrefix !== "function") {
            return;
        }
        unregisterYeongilTrackablesByPrefix("arctic-drone-");
    }

    function startArcticDroneAnimationLoop() {
        stopArcticDroneAnimationLoop();
        arcticDroneRenderTimer = setInterval(function () {
            updateArcticDroneEntities();
            requestSceneRender();
        }, DRONE_RENDER_INTERVAL_MS);
    }

    function stopArcticDroneAnimationLoop() {
        if (arcticDroneRenderTimer) {
            clearInterval(arcticDroneRenderTimer);
            arcticDroneRenderTimer = null;
        }
    }

    function updateArcticDroneEntities() {
        if (!viewer || !viewer.entities || !arcticDroneSpecs.length) {
            return;
        }
        var elapsedSeconds = Math.max(0.0, (Date.now() - arcticDroneAnimationStartedAt) / 1000.0);
        for (var i = 0; i < arcticDroneSpecs.length; i++) {
            updateOneArcticDrone(arcticDroneSpecs[i], elapsedSeconds);
        }
    }

    
    // updateArcticDroneEntities 내부에서 각 드론마다 실행됨.  
    /* [드론 선택 시]
     * 현재 이 드론이 사용자가 클릭한 드론(arcticDroneSelectedId)이라면, model.scale을 1.22배 키우고, model.color를 노란색(#ffd45c)으로 변경하며, 라벨 텍스트에 "TRACKING" 문구를 추가하여 세팅합니다.
     * */
    function updateOneArcticDrone(spec, elapsedSeconds) {
        if (!spec || !spec.entity) {
            return;
        }
        var position = computeArcticDronePosition(spec, elapsedSeconds);
        spec.entity.position = position;
        spec.entity.orientation = computeArcticDroneOrientation(spec, position, elapsedSeconds);
        spec.currentPosition = position;

        var selected = spec.id === arcticDroneSelectedId;
        if (spec.entity.model) {
            spec.entity.model.scale = spec.scale * (selected ? 1.22 : 1.0);
            spec.entity.model.color = selected
                ? Cesium.Color.fromCssColorString("#ffd45c").withAlpha(0.98)
                : Cesium.Color.WHITE.withAlpha(0.96);
            spec.entity.model.colorBlendAmount = selected ? 0.28 : spec.colorBlend;
        }
        if (spec.entity.label) {
            spec.entity.label.show = true;
            spec.entity.label.text = selected ? spec.name + " TRACKING" : spec.name;
            spec.entity.label.fillColor = selected
                ? Cesium.Color.fromCssColorString("#ffd766")
                : Cesium.Color.fromCssColorString("#7eeeff");
        }
    }

    // 선형 패트롤 궤적 계산
    function computeArcticDronePosition(spec, elapsedSeconds) {
        var progress = Math.sin(spec.phase + elapsedSeconds * spec.patrolSpeed);
        var halfLength = spec.patrolLengthDegrees * 0.5;
        var eastDegrees = Math.sin(spec.patrolBearingRadians) * halfLength * progress;
        var northDegrees = Math.cos(spec.patrolBearingRadians) * halfLength * progress;
        var lonScale = Math.max(0.2, Math.cos(Cesium.Math.toRadians(spec.baseLat)));
        var lon = normalizeLongitudeDegrees(spec.baseLon + eastDegrees / lonScale);
        var lat = clampNumber(spec.baseLat + northDegrees, 73.0, 86.0);
        var height = spec.baseHeight;
        return Cesium.Cartesian3.fromDegrees(lon, lat, height);
    }

    function computeArcticDroneOrientation(spec, position, elapsedSeconds) {
        var progressDerivative = Math.cos(spec.phase + elapsedSeconds * spec.patrolSpeed);
        var heading = spec.patrolBearingRadians + (progressDerivative < 0.0 ? Math.PI : 0.0);
        if (!isFinite(heading)) {
            heading = spec.currentHeading || 0.0;
        }
        spec.currentHeading = heading;
        return Cesium.Transforms.headingPitchRollQuaternion(
            position,
            new Cesium.HeadingPitchRoll(heading + DRONE_MODEL_HEADING_OFFSET_RADIANS, 0.0, 0.0)
        );
    }

    function ensureArcticDronePickingHandler() {
        if (arcticDronePickHandler || !viewer || !viewer.scene || !viewer.scene.canvas || !Cesium.ScreenSpaceEventHandler) {
            return;
        }
        arcticDronePickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        arcticDronePickHandler.setInputAction(function (movement) {
            var spec = findPickedArcticDrone(movement.position);
            if (spec) {
                selectArcticDrone(spec.id);
            } else if (arcticDroneFollowId) {
                releaseArcticDroneCameraFollow();
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        if (Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK) {
            arcticDronePickHandler.setInputAction(function (movement) {
                if (typeof isYeongilTrackablePickTarget === "function" && isYeongilTrackablePickTarget(movement.position)) {
                    return;
                }
                var spec = findPickedArcticDrone(movement.position);
                if (spec) {
                    focusArcticDrone(spec.id);
                }
            }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
        }
    }

    function ensureArcticDroneMouseReleaseHandler() {
        if (arcticDroneMouseReleaseInstalled || !viewer || !viewer.scene || !viewer.scene.canvas) {
            return;
        }
        var canvas = viewer.scene.canvas;
        var releaseFromPointer = function (event) {
            if (!arcticDroneFollowId) {
                return;
            }
            if (event.button === 0 || event.button === 2) {
                releaseArcticDroneCameraFollow();
            }
        };
        canvas.addEventListener("pointerdown", releaseFromPointer, true);
        canvas.addEventListener("mousedown", releaseFromPointer, true);
        canvas.addEventListener("contextmenu", function (event) {
            if (arcticDroneFollowId) {
                event.preventDefault();
            }
        }, false);
        arcticDroneMouseReleaseInstalled = true;
    }

    function findPickedArcticDrone(windowPosition) {
        if (!viewer || !viewer.scene || !windowPosition) {
            return null;
        }
        var pickedList = [];
        try {
            pickedList = viewer.scene.drillPick ? viewer.scene.drillPick(windowPosition, 12) : [viewer.scene.pick(windowPosition)];
        } catch (e) {
            pickedList = [];
        }
        for (var i = 0; i < pickedList.length; i++) {
            var candidate = pickedList[i];
            var entity = candidate && (candidate.id || (candidate.primitive && candidate.primitive.id));
            var droneId = entity && entity.arcticDroneId;
            if (droneId) {
                return getArcticDroneSpecById(droneId);
            }
        }
        return null;
    }

    function selectArcticDrone(droneId) {
        arcticDroneSelectedId = droneId;
        updateArcticDroneEntities();
        requestSceneRender();
    }

    // 왼쪽 마우스 버튼 더블 클릭 시 해당 객체(드론)에게 중점이 맞춰지는 곳으로 카메라가 이동
    function focusArcticDrone(droneId) {
        var spec = getArcticDroneSpecById(droneId);
        if (!spec || !spec.entity || !viewer || !viewer.camera) {
            return;
        }
        selectArcticDrone(droneId);
        arcticDroneFollowId = droneId;
        var followToken = ++arcticDroneFollowToken;
        var offset = new Cesium.HeadingPitchRange(
            Cesium.Math.toRadians(0.0),
            Cesium.Math.toRadians(DRONE_FOCUS_PITCH_DEGREES),
            DRONE_FOCUS_RANGE_METERS
        );
        try {
            if (viewer.flyTo) {
                var flight = viewer.flyTo(spec.entity, {
                    duration: 1.1,
                    offset: offset
                });
                if (flight && typeof flight.then === "function") {
                    flight.then(function () {
                        if (arcticDroneFollowId === droneId && arcticDroneFollowToken === followToken) {
                            viewer.trackedEntity = spec.entity;
                        }
                    });
                }
            }
            viewer.trackedEntity = spec.entity;
        } catch (e) {
            console.warn("drone focus failed", e);
            viewer.trackedEntity = spec.entity;
        }
    }

    function releaseArcticDroneCameraFollow() {
        if (!viewer) {
            return;
        }
        arcticDroneFollowToken++;
        if (viewer.trackedEntity) {
            viewer.trackedEntity = undefined;
        }
        if (viewer.camera && viewer.camera.lookAtTransform && Cesium.Matrix4) {
            try {
                viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
            } catch (e) {
                console.warn("drone camera follow release failed", e);
            }
        }
        arcticDroneFollowId = null;
    }

    function getArcticDroneSpecById(droneId) {
        for (var i = 0; i < arcticDroneSpecs.length; i++) {
            if (arcticDroneSpecs[i].id === droneId) {
                return arcticDroneSpecs[i];
            }
        }
        return null;
    }

    function createDeterministicRandom(seed) {
        var value = seed >>> 0;
        return function () {
            value = (value * 1664525 + 1013904223) >>> 0;
            return value / 4294967296;
        };
    }

    function randomBetween(randomFn, min, max) {
        return min + (max - min) * randomFn();
    }

    function padNumber(value, length) {
        var text = String(value);
        while (text.length < length) {
            text = "0" + text;
        }
        return text;
    }

    global.startArcticDronePrototype = startArcticDronePrototype;
    global.stopArcticDronePrototype = stopArcticDronePrototype;
    global.focusArcticDrone = focusArcticDrone;

    installArcticDroneBootstrap();
})(window);
/**************************************************************************
 * DRONE LAYER END
 **************************************************************************/
