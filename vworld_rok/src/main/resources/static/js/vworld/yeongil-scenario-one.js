/**************************************************************************
 * YEONGIL SCENARIO 1 FLEET FLOW START
 * - A phase only: Lebanon-origin logistics ships approach Damupo and enter
 *   the Yeongil waiting zone.
 * - B/C phase fields are prepared in ship definitions, but berth/unloading/
 *   safe-zone departure state transitions are intentionally left for later.
 * - Public legacy functions are kept so existing buttons/stat refresh logic
 *   can continue to call startScenarioOneShip(), clearScenarioOneShip(), etc.
 **************************************************************************/

    var scenarioOneShipEntity = null;
    var scenarioOneShipTrailEntity = null;
    var scenarioOneShipTimer = null;
    var scenarioOneShipState = null;
    var scenarioOneShipTrailPositions = [];

    var scenarioOneFleetState = null;
    var scenarioOneFleetShips = [];
    var scenarioOneFleetTimer = null;
    var scenarioOneLastStatsRefreshTime = 0;

    var SCENARIO_ONE_SHIP_PREFIX = "scenario-one-ship-";
    var SCENARIO_ONE_TRAIL_PREFIX = "scenario-one-trail-";
    var SCENARIO_ONE_TICK_MS = 33;
    var SCENARIO_ONE_SHIP_HEIGHT_METERS = 8.0;
    var SCENARIO_ONE_ROUTE_OFFSET_LIMIT_METERS = 105.0;
    var SCENARIO_ONE_MIN_DURATION_MS = 18000;
    var SCENARIO_ONE_MAX_DURATION_MS = 43000;
    var SCENARIO_ONE_STATS_REFRESH_THROTTLE_MS = 360;

    function startScenarioOneShip() {
        startScenarioOneFleet();
    }

    function startScenarioOneFleet() {
        if (!viewer || !viewer.entities || typeof Cesium === "undefined") {
            alert("viewer is not ready yet.");
            return;
        }

        clearScenarioOneFleet(false);

        if (typeof applyYeongilWaitingZone === "function" && !yeongilWaitingZoneVisible) {
            applyYeongilWaitingZone(false);
        }

        var seed = Date.now() % 2147483647;
        var baseRoute = typeof buildYeongilScenarioDamupoToWaitingRoute === "function"
            ? buildYeongilScenarioDamupoToWaitingRoute()
            : buildScenarioOneDamupoToWaitingRoute();
        var fleetRandom = createScenarioOneRandom(seed || 20260610);
        var definitions = buildScenarioOneRandomFleetDefinitions(seed, fleetRandom);
        var loiterSlots = typeof assignYeongilScenarioLoiterSlots === "function"
            ? assignYeongilScenarioLoiterSlots(definitions.length, createScenarioOneRandom(seed + 55103))
            : [];

        scenarioOneFleetState = {
            seed: seed,
            startedAt: Date.now(),
            running: true,
            completed: false,
            totalShips: definitions.length,
            arrivedShips: 0,
            currentPhase: "approach",
            loiterSlots: loiterSlots
        };
        scenarioOneShipState = scenarioOneFleetState;
        scenarioOneFleetShips = [];

        for (var i = 0; i < definitions.length; i++) {
            var shipRandom = createScenarioOneRandom((seed || 20260610) + (i + 1) * 9973);
            scenarioOneFleetShips.push(buildScenarioOneFleetShipState(
                definitions[i],
                i,
                baseRoute,
                shipRandom
            ));
        }

        moveToScenarioOneRoute(baseRoute);
        scenarioOneFleetTimer = window.setInterval(updateScenarioOneFleetAnimation, SCENARIO_ONE_TICK_MS);
        scenarioOneShipTimer = scenarioOneFleetTimer;
        updateScenarioOneFleetAnimation();
        updateScenarioOneUi();
        requestSceneRender();
    }

    function stopScenarioOneFleet() {
        clearScenarioOneFleet(true);
    }

    function clearScenarioOneShip(requestRender) {
        clearScenarioOneFleet(requestRender);
    }

    function clearScenarioOneFleet(requestRender) {
        stopScenarioOneShipTimer();

        if (typeof clearYeongilTrackableSelection === "function") {
            clearYeongilTrackableSelection();
        }

        if (typeof unregisterYeongilTrackablesByPrefix === "function") {
            unregisterYeongilTrackablesByPrefix(SCENARIO_ONE_SHIP_PREFIX);
        }

        if (viewer && viewer.entities) {
            for (var i = 0; i < scenarioOneFleetShips.length; i++) {
                removeScenarioOneEntity(scenarioOneFleetShips[i].entity);
                removeScenarioOneEntity(scenarioOneFleetShips[i].trailEntity);
            }
            removeScenarioOneEntitiesByPrefix(SCENARIO_ONE_SHIP_PREFIX);
            removeScenarioOneEntitiesByPrefix(SCENARIO_ONE_TRAIL_PREFIX);
            removeScenarioOneEntity(viewer.entities.getById("yeongil-scenario-one-damupo-waiting-ship"));
            removeScenarioOneEntity(viewer.entities.getById("yeongil-scenario-one-damupo-waiting-trail"));
        }

        scenarioOneFleetState = null;
        scenarioOneFleetShips = [];
        scenarioOneShipState = null;
        scenarioOneShipEntity = null;
        scenarioOneShipTrailEntity = null;
        scenarioOneShipTrailPositions = [];
        scenarioOneLastStatsRefreshTime = 0;

        updateScenarioOneUi();
        requestScenarioOneStatsRefresh(true);
        if (requestRender !== false) {
            requestSceneRender();
        }
    }

    function moveToScenarioOneShip() {
        var target = findScenarioOneCameraTarget();
        if (!target || !viewer || !viewer.camera) {
            return;
        }
        viewer.camera.flyToBoundingSphere(
            new Cesium.BoundingSphere(target, 950.0),
            {
                duration: 1.0,
                offset: new Cesium.HeadingPitchRange(0.0, Cesium.Math.toRadians(-45.0), 2600.0)
            }
        );
    }

    var SCENARIO_ONE_FLEET_SIZE = 15;
    var SCENARIO_ONE_RANDOM_SPEED_MIN = 420;
    var SCENARIO_ONE_RANDOM_SPEED_MAX = 920;
    var SCENARIO_ONE_BERTH_ZONE_POOL = ["zone1", "zone2", "zone3", "zone4"];
    var SCENARIO_ONE_SHIP_NAME_TEMPLATES = [
        "청해 보급선", "의무 지원선", "탄약 수송선", "통신 장비선", "기동 장비선",
        "급식 보급선", "우선 하역선", "유류 보급선", "공병 장비선", "후속 탄약선",
        "의무 후송선", "복합 보급선", "대형 장비선", "최종 보급선", "전술 보급선"
    ];
    var SCENARIO_ONE_CARGO_TON_RANGES = {
        ammunition: { min: 80, max: 650 },
        medical: { min: 20, max: 120 },
        fuel: { min: 50, max: 480 },
        rations: { min: 30, max: 220 },
        vehicles: { min: 30, max: 200 },
        communications: { min: 15, max: 90 }
    };
    var SCENARIO_ONE_SPAWN_GAP_MIN_MS = 2000;
    var SCENARIO_ONE_SPAWN_GAP_MAX_MS = 5000;
    var SCENARIO_ONE_UNLOAD_SCORE_CARGO_WEIGHT = 100000;
    var SCENARIO_ONE_UNLOAD_SCORE_TON_WEIGHT = 100;
    var SCENARIO_ONE_UNLOAD_SCORE_ARRIVED_MAX = 1000000000000;

    function buildScenarioOneFleetShipDefinitions() {
        return buildScenarioOneRandomFleetDefinitions(Date.now(), createScenarioOneRandom(Date.now() % 2147483647));
    }

    function buildScenarioOneRandomFleetDefinitions(seed, random) {
        var definitions = [];
        var cargoIds = getScenarioOneCargoCatalogIds();
        var cumulativeStartDelayMs = 0;
        for (var i = 0; i < SCENARIO_ONE_FLEET_SIZE; i++) {
            if (i > 0) {
                cumulativeStartDelayMs += pickScenarioOneSpawnGapMs(random);
            }
            definitions.push(buildScenarioOneRandomShipDefinition(
                i + 1,
                random,
                cargoIds,
                cumulativeStartDelayMs
            ));
        }
        return definitions;
    }

    function getScenarioOneCargoCatalogIds() {
        if (typeof getYeongilCargoCatalogSorted === "function") {
            var sorted = getYeongilCargoCatalogSorted();
            var ids = [];
            for (var i = 0; i < sorted.length; i++) {
                ids.push(sorted[i].id);
            }
            return ids;
        }
        return ["ammunition", "fuel", "medical", "rations", "communications", "vehicles"];
    }

    function pickScenarioOneSpawnGapMs(random) {
        var span = SCENARIO_ONE_SPAWN_GAP_MAX_MS - SCENARIO_ONE_SPAWN_GAP_MIN_MS;
        return SCENARIO_ONE_SPAWN_GAP_MIN_MS + Math.floor((random ? random() : Math.random()) * (span + 1));
    }

    function buildScenarioOneRandomShipDefinition(number, random, cargoIds, startDelayMs) {
        var speed = Math.round(
            SCENARIO_ONE_RANDOM_SPEED_MIN
            + random() * (SCENARIO_ONE_RANDOM_SPEED_MAX - SCENARIO_ONE_RANDOM_SPEED_MIN)
        );
        var derived = deriveScenarioOneShipVisualFromSpeed(speed, random() < 0.14);
        var laneOffsetMeters = (random() * 2.0 - 1.0) * SCENARIO_ONE_ROUTE_OFFSET_LIMIT_METERS;
        var preferredBerthZones = pickScenarioOnePreferredBerthZones(random);
        var cargoItems = buildScenarioOneRandomCargoItems(random, cargoIds);
        var nameTemplate = SCENARIO_ONE_SHIP_NAME_TEMPLATES[(number - 1) % SCENARIO_ONE_SHIP_NAME_TEMPLATES.length];
        var padded = number < 10 ? "0" + number : String(number);
        return buildScenarioOneShipDefinition(
            number,
            nameTemplate + " " + padded,
            derived.vesselType,
            derived.sizeClass,
            derived.modelType,
            derived.scale,
            speed,
            startDelayMs || 0,
            laneOffsetMeters,
            preferredBerthZones,
            cargoItems
        );
    }

    function deriveScenarioOneShipVisualFromSpeed(speed, forcePassenger) {
        var sizeClass = speed >= 750 ? "light" : speed >= 580 ? "medium" : "heavy";
        var vesselType = forcePassenger ? "passenger" : "cargo";
        var modelType = vesselType === "passenger" ? "cruise" : "cargo";
        var scale = clampScenarioOneNumber(0.22 + speed / 1400.0, 0.24, 0.64);
        return {
            vesselType: vesselType,
            sizeClass: sizeClass,
            modelType: modelType,
            scale: scale
        };
    }

    function pickScenarioOnePreferredBerthZones(random) {
        var pool = SCENARIO_ONE_BERTH_ZONE_POOL.slice();
        var count = random() < 0.35 ? 1 : 2;
        var picked = [];
        while (picked.length < count && pool.length > 0) {
            var index = Math.floor(random() * pool.length);
            picked.push(pool.splice(index, 1)[0]);
        }
        return picked.length ? picked : ["zone3"];
    }

    function buildScenarioOneRandomCargoItems(random, cargoIds) {
        var available = cargoIds && cargoIds.length ? cargoIds.slice() : getScenarioOneCargoCatalogIds();
        var itemCount = 1 + Math.floor(random() * 3);
        var items = [];
        while (items.length < itemCount && available.length > 0) {
            var cargoIndex = Math.floor(random() * available.length);
            var cargoId = available.splice(cargoIndex, 1)[0];
            var range = SCENARIO_ONE_CARGO_TON_RANGES[cargoId] || { min: 20, max: 120 };
            var tons = Math.round(range.min + random() * (range.max - range.min));
            items.push({
                cargoId: cargoId,
                tons: Math.max(1, tons),
                priority: 1
            });
        }
        if (!items.length) {
            items.push({ cargoId: "rations", tons: 60, priority: 1 });
        }
        if (typeof sortYeongilCargoItemsByMilitaryPriority === "function") {
            return sortYeongilCargoItemsByMilitaryPriority(items);
        }
        return items;
    }

    function computeScenarioOneGlobalUnloadPriorityScore(input) {
        input = input || {};
        var cargoItems = input.cargoItems || [];
        var sortedItems = typeof sortYeongilCargoItemsByMilitaryPriority === "function"
            ? sortYeongilCargoItemsByMilitaryPriority(cargoItems)
            : cargoItems;
        var primary = sortedItems.length ? sortedItems[0] : null;
        var score = 0;

        if (primary) {
            var sortOrder = typeof getYeongilMilitaryCargoSortOrder === "function"
                ? getYeongilMilitaryCargoSortOrder(primary.cargoId)
                : 99;
            score += Math.max(0, 7 - sortOrder) * SCENARIO_ONE_UNLOAD_SCORE_CARGO_WEIGHT;
            score += Math.max(0, Number(primary.tons) || 0) * SCENARIO_ONE_UNLOAD_SCORE_TON_WEIGHT;
        }

        score += resolveScenarioOneUnloadSizeClassBonus(input.sizeClass);

        if (input.arrivedAt) {
            score += Math.max(0, SCENARIO_ONE_UNLOAD_SCORE_ARRIVED_MAX - Number(input.arrivedAt));
        }

        return Math.round(score);
    }

    function resolveScenarioOneUnloadSizeClassBonus(sizeClass) {
        if (sizeClass === "light") {
            return 60;
        }
        if (sizeClass === "medium") {
            return 30;
        }
        return 0;
    }

    function applyScenarioOneGlobalUnloadPriorityScore(definition, arrivedAt) {
        if (!definition) {
            return 0;
        }
        var score = computeScenarioOneGlobalUnloadPriorityScore({
            cargoItems: definition.cargoItems,
            sizeClass: definition.sizeClass,
            arrivedAt: arrivedAt || null
        });
        definition.globalUnloadPriorityScore = score;
        return score;
    }

    function buildScenarioOneFleetShipDefinitionsLegacy() {
        return [
            buildScenarioOneShipDefinition(1, "청해 보급선 01", "cargo", "heavy", "cargo", 0.58, 520, 0, -84, ["zone4"], [
                { cargoId: "ammunition", tons: 520, priority: 1 },
                { cargoId: "vehicles", tons: 96, priority: 2 },
                { cargoId: "fuel", tons: 150, priority: 3 }
            ]),
            buildScenarioOneShipDefinition(2, "청해 보급선 02", "cargo", "medium", "cargo", 0.46, 620, 0, -52, ["zone3", "zone4"], [
                { cargoId: "fuel", tons: 240, priority: 1 },
                { cargoId: "rations", tons: 72, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(3, "의무 지원선 03", "passenger", "light", "cruise", 0.28, 790, 0, -18, ["zone1", "zone2"], [
                { cargoId: "medical", tons: 95, priority: 1 },
                { cargoId: "communications", tons: 20, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(4, "탄약 수송선 04", "cargo", "heavy", "cargo", 0.56, 540, 0, 26, ["zone4", "zone3"], [
                { cargoId: "ammunition", tons: 610, priority: 1 },
                { cargoId: "fuel", tons: 90, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(5, "통신 장비선 05", "cargo", "medium", "cargo", 0.40, 680, 0, 66, ["zone2", "zone3"], [
                { cargoId: "communications", tons: 82, priority: 1 },
                { cargoId: "vehicles", tons: 38, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(6, "기동 장비선 06", "cargo", "heavy", "cargo", 0.60, 500, 0, -70, ["zone4"], [
                { cargoId: "vehicles", tons: 140, priority: 1 },
                { cargoId: "fuel", tons: 180, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(7, "급식 보급선 07", "cargo", "medium", "cargo", 0.38, 710, 0, -34, ["zone3", "zone2"], [
                { cargoId: "rations", tons: 210, priority: 1 },
                { cargoId: "medical", tons: 28, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(8, "우선 하역선 08", "cargo", "light", "cruise", 0.26, 850, 0, 8, ["zone1"], [
                { cargoId: "medical", tons: 48, priority: 1 },
                { cargoId: "ammunition", tons: 80, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(9, "유류 보급선 09", "cargo", "heavy", "cargo", 0.55, 530, 0, 50, ["zone4", "zone3"], [
                { cargoId: "fuel", tons: 460, priority: 1 },
                { cargoId: "communications", tons: 18, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(10, "공병 장비선 10", "cargo", "medium", "cargo", 0.44, 650, 0, 86, ["zone3"], [
                { cargoId: "vehicles", tons: 110, priority: 1 },
                { cargoId: "rations", tons: 64, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(11, "후속 탄약선 11", "cargo", "medium", "cargo", 0.42, 665, 0, -58, ["zone3", "zone4"], [
                { cargoId: "ammunition", tons: 360, priority: 1 },
                { cargoId: "fuel", tons: 82, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(12, "의무 후송선 12", "passenger", "light", "cruise", 0.24, 870, 0, -20, ["zone1", "zone2"], [
                { cargoId: "medical", tons: 72, priority: 1 },
                { cargoId: "rations", tons: 26, priority: 2 }
            ]),
            buildScenarioOneShipDefinition(13, "복합 보급선 13", "cargo", "medium", "cargo", 0.43, 690, 0, 20, ["zone2", "zone3"], [
                { cargoId: "rations", tons: 120, priority: 1 },
                { cargoId: "communications", tons: 34, priority: 2 },
                { cargoId: "fuel", tons: 70, priority: 3 }
            ]),
            buildScenarioOneShipDefinition(14, "대형 장비선 14", "cargo", "heavy", "cargo", 0.62, 490, 0, 58, ["zone4"], [
                { cargoId: "vehicles", tons: 180, priority: 1 },
                { cargoId: "ammunition", tons: 260, priority: 2 },
                { cargoId: "fuel", tons: 110, priority: 3 }
            ]),
            buildScenarioOneShipDefinition(15, "최종 보급선 15", "cargo", "medium", "cargo", 0.39, 735, 0, 94, ["zone3", "zone2"], [
                { cargoId: "rations", tons: 96, priority: 1 },
                { cargoId: "medical", tons: 42, priority: 2 },
                { cargoId: "communications", tons: 22, priority: 3 }
            ])
        ];
    }

    function buildScenarioOneShipDefinition(number, name, vesselType, sizeClass, modelType, scale, speedMetersPerSecond, startDelayMs, laneOffsetMeters, preferredBerthZones, cargoItems) {
        var padded = number < 10 ? "0" + number : String(number);
        return {
            id: SCENARIO_ONE_SHIP_PREFIX + padded,
            name: name,
            shortLabel: "S1-" + padded,
            vesselType: vesselType,
            sizeClass: sizeClass,
            modelType: modelType,
            scale: scale,
            minimumPixelSize: sizeClass === "heavy" ? 12 : 9,
            maximumScale: sizeClass === "heavy" ? 26 : 20,
            speedMetersPerSecond: speedMetersPerSecond,
            startDelayMs: startDelayMs,
            laneOffsetMeters: laneOffsetMeters,
            cargoItems: cargoItems,
            preferredBerthZones: preferredBerthZones,
            metadata: {
                origin: "레바논 군수물자 선적 후 영일만 접근",
                scenario: "scenario-1",
                phasePlan: "A:입항/대기, B:접안/하역, C:퇴항/안전구역"
            },
            globalUnloadPriorityScore: 0
        };
    }

    function buildScenarioOneFleetShipState(definition, index, baseRoute, random) {
        applyScenarioOneGlobalUnloadPriorityScore(definition, null);
        var route = buildScenarioOneShipRoute(baseRoute, definition, index, random);
        var metrics = buildScenarioOneRouteMetrics(route);
        return {
            definition: definition,
            index: index,
            route: route,
            metrics: metrics,
            entity: null,
            trailEntity: null,
            trailPositions: [],
            startTime: scenarioOneFleetState.startedAt + definition.startDelayMs,
            durationMs: resolveScenarioOneDurationMs(
                metrics ? metrics.totalDistanceMeters : 0.0,
                definition.speedMetersPerSecond
            ),
            heading: 0.0,
            roll: 0.0,
            phase: "pending",
            statusText: "출발 대기",
            progress: 0.0,
            arrivedAt: null,
            globalUnloadPriorityScore: definition.globalUnloadPriorityScore || 0
        };
    }

    function buildScenarioOneShipRoute(baseRoute, definition, index, random) {
        var route = [];
        if (typeof buildYeongilScenarioStagingPoint === "function") {
            route.push(buildYeongilScenarioStagingPoint(random));
        } else {
            var start = baseRoute[0];
            route.push(offsetScenarioOneCoordinate(start, 280.0, -760.0, "레바논 선적 후 접근 대기점"));
        }

        for (var i = 0; i < baseRoute.length - 1; i++) {
            var offsetMeters = clampScenarioOneNumber(
                definition.laneOffsetMeters + (random() - 0.5) * 72.0,
                -SCENARIO_ONE_ROUTE_OFFSET_LIMIT_METERS,
                SCENARIO_ONE_ROUTE_OFFSET_LIMIT_METERS
            );
            route.push(offsetScenarioOneRoutePoint(baseRoute, i, offsetMeters));
        }

        if (scenarioOneFleetState && scenarioOneFleetState.loiterSlots && scenarioOneFleetState.loiterSlots[index]) {
            route.push({
                lon: scenarioOneFleetState.loiterSlots[index].lon,
                lat: scenarioOneFleetState.loiterSlots[index].lat,
                name: scenarioOneFleetState.loiterSlots[index].name
            });
        } else if (typeof resolveYeongilScenarioWaitingLoiterSlot === "function") {
            route.push(resolveYeongilScenarioWaitingLoiterSlot(index, random));
        } else {
            route.push(buildScenarioOneWaitingSlotFallback(index, random));
        }
        return route;
    }

    function buildScenarioOneWaitingSlotFallback(index, random) {
        var center = YEONGIL_WAITING_ZONE_CENTER || { lon: 129.492234, lat: 36.078503 };
        var radiusMeters = resolveScenarioOneWaitingZoneRadiusMeters();
        var slotRadius = Math.max(220.0, Math.min(radiusMeters * 0.52, 640.0));
        var ringOffset = (index % 5) * 58.0;
        var bearing = (205.0 + index * 23.0 + (random() - 0.5) * 12.0) % 360.0;
        return computeScenarioOneDestination(center.lon, center.lat, bearing, slotRadius - ringOffset);
    }

    function updateScenarioOneFleetAnimation() {
        if (!scenarioOneFleetState) {
            stopScenarioOneShipTimer();
            return;
        }

        var now = Date.now();
        var activeOrPending = 0;
        var arrivedCount = 0;

        for (var i = 0; i < scenarioOneFleetShips.length; i++) {
            var shipState = scenarioOneFleetShips[i];
            if (shipState.phase === "pending" && now >= shipState.startTime) {
                activateScenarioOneFleetShip(shipState);
            }
            if (shipState.phase === "approach") {
                updateScenarioOneFleetShipApproach(shipState, now);
            }
            if (shipState.phase === "arrived") {
                arrivedCount++;
            }
            if (shipState.phase !== "pending") {
                activeOrPending++;
            }
        }

        scenarioOneFleetState.arrivedShips = arrivedCount;
        scenarioOneFleetState.activeShips = activeOrPending;

        if (arrivedCount >= scenarioOneFleetShips.length && scenarioOneFleetShips.length > 0) {
            completeScenarioOneFleet();
        }

        requestScenarioOneStatsRefresh(false);
        requestSceneRender();
    }

    function activateScenarioOneFleetShip(shipState) {
        if (!shipState || shipState.entity || !shipState.metrics) {
            return;
        }

        var first = shipState.route[0];
        var second = shipState.route[1] || first;
        var startPosition = buildScenarioOneShipPosition(first.lon, first.lat);
        var startHeading = computeScenarioOneHeadingRadians(first, second);
        shipState.heading = startHeading;
        shipState.phase = "approach";
        shipState.statusText = "다무포 진입항로 접근";
        shipState.trailPositions = [startPosition];

        shipState.trailEntity = viewer.entities.add({
            id: SCENARIO_ONE_TRAIL_PREFIX + shipState.definition.id.replace(SCENARIO_ONE_SHIP_PREFIX, ""),
            name: shipState.definition.name + " 이동 항적",
            show: false,
            polyline: {
                positions: new Cesium.CallbackProperty(function () {
                    return shipState.trailPositions;
                }, false),
                width: 2,
                clampToGround: false,
                material: resolveScenarioOneTrailColor(shipState.index)
            }
        });

        shipState.entity = viewer.entities.add({
            id: shipState.definition.id,
            name: shipState.definition.name,
            position: startPosition,
            orientation: buildScenarioOneShipOrientation(startPosition, startHeading, 0.0),
            model: {
                uri: resolveScenarioOneShipModelUrl(shipState.definition.modelType),
                scale: shipState.definition.scale,
                minimumPixelSize: shipState.definition.minimumPixelSize,
                maximumScale: shipState.definition.maximumScale,
                runAnimations: true
            },
            label: {
                text: buildScenarioOneShipLabelText(shipState),
                font: "bold 12px sans-serif",
                fillColor: Cesium.Color.WHITE,
                outlineColor: Cesium.Color.fromCssColorString("#09202c"),
                outlineWidth: 4,
                style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                showBackground: true,
                backgroundColor: Cesium.Color.fromCssColorString("#0c3446").withAlpha(0.68),
                pixelOffset: new Cesium.Cartesian2(0, -34),
                verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0.0, 150000.0)
            },
            properties: {
                trackableId: shipState.definition.id,
                trackableType: "ship",
                trackableCategory: "scenario"
            }
        });

        if (!scenarioOneShipEntity) {
            scenarioOneShipEntity = shipState.entity;
            scenarioOneShipTrailEntity = shipState.trailEntity;
            scenarioOneShipTrailPositions = shipState.trailPositions;
        }

        registerScenarioOneTrackable(shipState);
        if (typeof ensureYeongilTrackablePickHandler === "function") {
            ensureYeongilTrackablePickHandler();
        }
        updateScenarioOneUi();
    }

    function updateScenarioOneFleetShipApproach(shipState, now) {
        if (!shipState || !shipState.entity || !shipState.metrics) {
            return;
        }

        var elapsedMs = now - shipState.startTime;
        var rawProgress = clampScenarioOneNumber(elapsedMs / shipState.durationMs, 0.0, 1.0);
        var routeProgress = easeInOutScenarioOneProgress(rawProgress);
        var sample = sampleScenarioOneRoute(shipState.metrics, routeProgress);
        if (!sample) {
            return;
        }

        var position = buildScenarioOneShipPosition(sample.lon, sample.lat);
        shipState.heading = computeScenarioOneHeadingRadians(sample.from, sample.to);
        shipState.progress = rawProgress;
        shipState.statusText = rawProgress >= 0.88 ? "선박 대기구역 진입" : "다무포 진입항로 이동";

        shipState.entity.position = position;
        shipState.entity.orientation = buildScenarioOneShipOrientation(position, shipState.heading, shipState.roll);
        if (shipState.entity.label) {
            shipState.entity.label.text = buildScenarioOneShipLabelText(shipState);
        }
        appendScenarioOneTrailPosition(shipState, position);

        if (rawProgress >= 1.0) {
            finishScenarioOneFleetShip(shipState, position);
        }
    }

    function finishScenarioOneFleetShip(shipState, position) {
        if (!shipState || shipState.phase === "arrived") {
            return;
        }
        shipState.phase = "arrived";
        shipState.statusText = "대기구역 도착";
        shipState.arrivedAt = Date.now();
        shipState.progress = 1.0;
        shipState.globalUnloadPriorityScore = applyScenarioOneGlobalUnloadPriorityScore(
            shipState.definition,
            shipState.arrivedAt
        );

        if (shipState.entity) {
            shipState.entity.position = position;
            if (shipState.entity.label) {
                shipState.entity.label.text = buildScenarioOneShipLabelText(shipState);
            }
        }
        registerScenarioOneTrackable(shipState);
        updateScenarioOneUi();
    }

    function completeScenarioOneFleet() {
        if (!scenarioOneFleetState || scenarioOneFleetState.completed) {
            return;
        }
        scenarioOneFleetState.completed = true;
        scenarioOneFleetState.running = false;
        scenarioOneFleetState.currentPhase = "waiting";
        stopScenarioOneShipTimer();
        updateScenarioOneUi();
        requestScenarioOneStatsRefresh(true);
    }

    function registerScenarioOneTrackable(shipState) {
        if (typeof registerYeongilScenarioShipTrackable !== "function" || !shipState || !shipState.entity) {
            return;
        }
        registerYeongilScenarioShipTrackable({
            id: shipState.definition.id,
            label: shipState.definition.name + " (레바논→영일만)",
            vesselType: shipState.definition.vesselType,
            includeInStats: true,
            entity: shipState.entity,
            getPosition: function () {
                return getYeongilTrackableEntityPosition(shipState.entity);
            },
            isVisible: function () {
                return !!shipState.entity && shipState.entity.show !== false;
            },
            cargoItems: shipState.definition.cargoItems,
            metadata: buildScenarioOneTrackableMetadata(shipState),
            popupFields: [
                ["운항 상태", function () { return resolveScenarioOneShipStatusText(shipState); }],
                ["크기 등급", function () { return shipState.definition.sizeClass; }],
                ["목표 접안구역", function () { return shipState.definition.preferredBerthZones.join(", "); }],
                ["속도 설정", function () { return Math.round(shipState.definition.speedMetersPerSecond) + " m/s"; }],
                ["하역 우선 점수", function () { return String(shipState.globalUnloadPriorityScore || shipState.definition.globalUnloadPriorityScore || 0); }]
            ]
        });
    }

    function unregisterScenarioOneTrackable() {
        if (typeof unregisterYeongilTrackablesByPrefix === "function") {
            unregisterYeongilTrackablesByPrefix(SCENARIO_ONE_SHIP_PREFIX);
        }
    }

    function buildScenarioOneTrackableMetadata(shipState) {
        var metadata = {};
        var source = shipState && shipState.definition ? shipState.definition.metadata : {};
        for (var key in source) {
            if (source.hasOwnProperty(key)) {
                metadata[key] = source[key];
            }
        }
        if (shipState && shipState.trailEntity) {
            metadata.trailEntity = shipState.trailEntity;
        }
        return metadata;
    }

    function resolveScenarioOneShipStatusText(shipState) {
        if (!shipState) {
            return "-";
        }
        if (shipState.phase === "pending") {
            var seconds = Math.max(0, Math.ceil((shipState.startTime - Date.now()) / 1000));
            return "출발 대기 (" + seconds + "초)";
        }
        if (shipState.phase === "approach") {
            return shipState.statusText + " " + Math.round(shipState.progress * 100) + "%";
        }
        return shipState.statusText || "대기구역 도착";
    }

    function buildScenarioOneShipLabelText(shipState) {
        if (!shipState || !shipState.definition) {
            return "시나리오1";
        }
        var suffix = shipState.phase === "arrived" ? "도착" : "접근";
        return shipState.definition.shortLabel + "\n" + suffix;
    }

    function buildScenarioOneDamupoToWaitingRoute() {
        if (typeof buildYeongilScenarioDamupoToWaitingRoute === "function") {
            return buildYeongilScenarioDamupoToWaitingRoute();
        }
        var waitingCenter = YEONGIL_WAITING_ZONE_CENTER || { lon: 129.492234, lat: 36.078503 };
        return [
            { lon: 129.6218, lat: 36.0260, name: "다무포 진입 시작" },
            { lon: 129.5980, lat: 36.0440, name: "다무포 해상 접근" },
            { lon: 129.593812, lat: 36.082461, name: "호미곶 동측 바다" },
            { lon: 129.5518311, lat: 36.0901856, name: "호미곶 북측 바다" },
            { lon: 129.5077045, lat: 36.082504, name: "대기구역 합류 전" },
            { lon: waitingCenter.lon, lat: waitingCenter.lat, name: "선박 대기구역" }
        ];
    }

    function buildScenarioOneRouteMetrics(route) {
        if (!route || route.length < 2) {
            return null;
        }

        var cumulative = [0.0];
        var total = 0.0;
        for (var i = 1; i < route.length; i++) {
            total += computeScenarioOneDistanceMeters(route[i - 1], route[i]);
            cumulative.push(total);
        }
        return {
            route: route,
            cumulativeDistances: cumulative,
            totalDistanceMeters: total
        };
    }

    function sampleScenarioOneRoute(metrics, progress) {
        var route = metrics.route;
        var distance = metrics.totalDistanceMeters * clampScenarioOneNumber(progress, 0.0, 1.0);
        var segmentIndex = route.length - 2;
        for (var i = 1; i < metrics.cumulativeDistances.length; i++) {
            if (distance <= metrics.cumulativeDistances[i]) {
                segmentIndex = i - 1;
                break;
            }
        }

        var from = route[segmentIndex];
        var to = route[segmentIndex + 1];
        var segmentStart = metrics.cumulativeDistances[segmentIndex];
        var segmentEnd = metrics.cumulativeDistances[segmentIndex + 1];
        var segmentDistance = Math.max(1.0, segmentEnd - segmentStart);
        var t = clampScenarioOneNumber((distance - segmentStart) / segmentDistance, 0.0, 1.0);
        return {
            lon: interpolateScenarioOneNumber(from.lon, to.lon, t),
            lat: interpolateScenarioOneNumber(from.lat, to.lat, t),
            from: from,
            to: to
        };
    }

    function offsetScenarioOneRoutePoint(route, index, offsetMeters) {
        var point = route[index];
        var previous = route[Math.max(0, index - 1)];
        var next = route[Math.min(route.length - 1, index + 1)];
        var scale = buildScenarioOneLocalScale(point);
        var east = (next.lon - previous.lon) * scale.lon;
        var north = (next.lat - previous.lat) * scale.lat;
        var length = Math.sqrt(east * east + north * north);
        if (length <= 0.000001) {
            return { lon: point.lon, lat: point.lat, name: point.name };
        }
        var perpendicularEast = -north / length;
        var perpendicularNorth = east / length;
        return offsetScenarioOneCoordinate(
            point,
            perpendicularEast * offsetMeters,
            perpendicularNorth * offsetMeters,
            point.name
        );
    }

    function offsetScenarioOneCoordinate(point, eastMeters, northMeters, name) {
        var scale = buildScenarioOneLocalScale(point);
        return {
            lon: point.lon + eastMeters / scale.lon,
            lat: point.lat + northMeters / scale.lat,
            name: name || point.name
        };
    }

    function buildScenarioOneLocalScale(point) {
        var latRad = Cesium.Math.toRadians(point.lat || 0.0);
        return {
            lat: 111132.0,
            lon: Math.max(1.0, 111320.0 * Math.cos(latRad))
        };
    }

    function moveToScenarioOneRoute(route) {
        if (!viewer || !viewer.camera || !route || route.length === 0) {
            return;
        }

        var west = route[0].lon;
        var east = route[0].lon;
        var south = route[0].lat;
        var north = route[0].lat;
        for (var i = 1; i < route.length; i++) {
            west = Math.min(west, route[i].lon);
            east = Math.max(east, route[i].lon);
            south = Math.min(south, route[i].lat);
            north = Math.max(north, route[i].lat);
        }

        viewer.camera.flyTo({
            destination: Cesium.Rectangle.fromDegrees(west - 0.019, south - 0.014, east + 0.014, north + 0.014),
            duration: 1.1
        });
    }

    function findScenarioOneCameraTarget() {
        var active = null;
        for (var i = 0; i < scenarioOneFleetShips.length; i++) {
            if (scenarioOneFleetShips[i].entity && scenarioOneFleetShips[i].phase === "approach") {
                active = scenarioOneFleetShips[i].entity;
                break;
            }
        }
        if (!active) {
            for (var j = 0; j < scenarioOneFleetShips.length; j++) {
                if (scenarioOneFleetShips[j].entity) {
                    active = scenarioOneFleetShips[j].entity;
                    break;
                }
            }
        }
        if (!active && scenarioOneShipEntity) {
            active = scenarioOneShipEntity;
        }
        if (!active || !active.position) {
            return null;
        }
        return active.position.getValue
            ? active.position.getValue(Cesium.JulianDate.now())
            : active.position;
    }

    function appendScenarioOneTrailPosition(shipState, position) {
        shipState.trailPositions.push(position);
    }

    function buildScenarioOneShipPosition(lon, lat) {
        return Cesium.Cartesian3.fromDegrees(lon, lat, SCENARIO_ONE_SHIP_HEIGHT_METERS);
    }

    function buildScenarioOneShipOrientation(position, heading, roll) {
        var adjustedHeading = heading + resolveScenarioOneShipHeadingOffset();
        if (typeof buildShipOrientationFromHeading === "function") {
            return buildShipOrientationFromHeading(position, adjustedHeading, roll || 0.0);
        }
        return Cesium.Transforms.headingPitchRollQuaternion(
            position,
            new Cesium.HeadingPitchRoll(adjustedHeading, 0.0, roll || 0.0)
        );
    }

    function resolveScenarioOneShipHeadingOffset() {
        return typeof shipModelHeadingOffsetRadians === "number" ? shipModelHeadingOffsetRadians : 0.0;
    }

    function resolveScenarioOneShipModelUrl(modelType) {
        if (modelType === "cargo" && typeof SHIP1_MODEL_URL !== "undefined") {
            return SHIP1_MODEL_URL;
        }
        return SHIP_MODEL_URL;
    }

    function resolveScenarioOneTrailColor(index) {
        var colors = ["#42d9ff", "#21f0aa", "#ffb84d", "#b481ff", "#ff6699"];
        return Cesium.Color.fromCssColorString(colors[index % colors.length]).withAlpha(0.64);
    }

    function computeScenarioOneHeadingRadians(from, to) {
        if (typeof computeRouteHeadingRadians === "function") {
            return computeRouteHeadingRadians(from, to);
        }
        var lon1 = Cesium.Math.toRadians(from.lon);
        var lat1 = Cesium.Math.toRadians(from.lat);
        var lon2 = Cesium.Math.toRadians(to.lon);
        var lat2 = Cesium.Math.toRadians(to.lat);
        var y = Math.sin(lon2 - lon1) * Math.cos(lat2);
        var x = Math.cos(lat1) * Math.sin(lat2)
            - Math.sin(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1);
        return Math.atan2(y, x);
    }

    function computeScenarioOneDistanceMeters(from, to) {
        if (typeof approximateDistanceMeters === "function") {
            return approximateDistanceMeters(from, to);
        }
        var latRad = Cesium.Math.toRadians((from.lat + to.lat) / 2.0);
        var metersPerDegLat = 111132.0;
        var metersPerDegLon = 111320.0 * Math.cos(latRad);
        var dx = (to.lon - from.lon) * metersPerDegLon;
        var dy = (to.lat - from.lat) * metersPerDegLat;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function computeScenarioOneDestination(lon, lat, bearingDegrees, distanceMeters) {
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

    function resolveScenarioOneDurationMs(totalDistanceMeters, speedMetersPerSecond) {
        var speed = Math.max(1.0, Number(speedMetersPerSecond) || 620.0);
        var duration = (Math.max(1.0, totalDistanceMeters) / speed) * 1000.0;
        return clampScenarioOneNumber(duration, SCENARIO_ONE_MIN_DURATION_MS, SCENARIO_ONE_MAX_DURATION_MS);
    }

    function resolveScenarioOneWaitingZoneRadiusMeters() {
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

    function easeInOutScenarioOneProgress(t) {
        var clamped = clampScenarioOneNumber(t, 0.0, 1.0);
        return clamped < 0.5
            ? 4.0 * clamped * clamped * clamped
            : 1.0 - Math.pow(-2.0 * clamped + 2.0, 3.0) / 2.0;
    }

    function interpolateScenarioOneNumber(a, b, t) {
        return a + (b - a) * t;
    }

    function clampScenarioOneNumber(value, min, max) {
        if (typeof clampNumber === "function") {
            return clampNumber(value, min, max);
        }
        var number = Number(value);
        if (isNaN(number)) {
            number = min;
        }
        return Math.max(min, Math.min(max, number));
    }

    function createScenarioOneRandom(seed) {
        var state = Math.max(1, Math.floor(seed) % 2147483647);
        return function () {
            state = (state * 48271) % 2147483647;
            return (state - 1) / 2147483646;
        };
    }

    function stopScenarioOneShipTimer() {
        if (scenarioOneFleetTimer) {
            window.clearInterval(scenarioOneFleetTimer);
            scenarioOneFleetTimer = null;
        }
        if (scenarioOneShipTimer) {
            window.clearInterval(scenarioOneShipTimer);
            scenarioOneShipTimer = null;
        }
        if (scenarioOneFleetState) {
            scenarioOneFleetState.running = false;
        }
    }

    function removeScenarioOneEntity(entity) {
        if (!entity || !viewer || !viewer.entities) {
            return;
        }
        try {
            viewer.entities.remove(entity);
        } catch (e) {
            console.warn("scenario one entity remove failed", e);
        }
    }

    function removeScenarioOneEntitiesByPrefix(idPrefix) {
        if (!viewer || !viewer.entities || !idPrefix) {
            return;
        }
        for (var i = 1; i <= 15; i++) {
            var padded = i < 10 ? "0" + i : String(i);
            removeScenarioOneEntity(viewer.entities.getById(idPrefix + padded));
        }
    }

    function requestScenarioOneStatsRefresh(force) {
        if (typeof refreshYeongilZoneShipStats !== "function") {
            return;
        }
        var now = Date.now();
        if (force || now - scenarioOneLastStatsRefreshTime >= SCENARIO_ONE_STATS_REFRESH_THROTTLE_MS) {
            scenarioOneLastStatsRefreshTime = now;
            refreshYeongilZoneShipStats();
        }
    }

    function updateScenarioOneUi() {
        var startButton = document.getElementById("scenarioOneStartButton");
        var stopButton = document.getElementById("scenarioOneStopButton");
        var visible = scenarioOneFleetShips.length > 0;
        var running = !!scenarioOneFleetTimer;
        var completed = !!(scenarioOneFleetState && scenarioOneFleetState.completed);

        if (startButton) {
            if (running) {
                startButton.textContent = "시나리오1 진행 중";
            } else if (visible && completed) {
                startButton.textContent = "시나리오1 재시작";
            } else if (visible) {
                startButton.textContent = "시나리오1 재시작";
            } else {
                startButton.textContent = "시나리오1";
            }
            startButton.title = "15척 군수 선박이 시간차를 두고 다무포 진입항로에서 선박 대기구역까지 이동합니다.";
        }
        if (stopButton) {
            stopButton.disabled = !visible && !running;
            stopButton.title = "시나리오1 선박과 항적만 정리합니다. 제1~4구역 정박 배경 선박은 유지됩니다.";
        }
        if (typeof setButtonActive === "function") {
            setButtonActive("scenarioOneStartButton", visible);
            setButtonActive("scenarioOneStopButton", visible || running);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", updateScenarioOneUi);
    } else {
        updateScenarioOneUi();
    }

/**************************************************************************
 * YEONGIL SCENARIO 1 FLEET FLOW END
 **************************************************************************/
