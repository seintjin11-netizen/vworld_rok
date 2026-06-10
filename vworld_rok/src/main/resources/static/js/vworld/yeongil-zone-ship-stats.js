/**************************************************************************
 * YEONGIL ZONE SHIP STATS START
 * - 선박 대기구역/안전구역 원 내부 선박 수 집계 전용 모듈
 * - 샘플 선박, AIS 선박, 시나리오1 선박, 선석 배경 GLB 선박을 독립적으로 수집
 * - 기존 대한민국 반경 카운트 로직은 읽기 전용 참고만 하고 수정하지 않는다.
 **************************************************************************/

    var yeongilZoneShipStatsTimer = null;
    var yeongilCargoStatsTimer = null;
    var yeongilZoneShipStatsDragBound = false;
    var yeongilCargoStatsDragBound = false;
    var yeongilZoneShipStatsDragging = false;
    var yeongilCargoStatsDragging = false;
    var yeongilZoneShipStatsDragOffset = { x: 0, y: 0 };
    var yeongilCargoStatsDragOffset = { x: 0, y: 0 };
    var YEONGIL_ZONE_SHIP_STATS_REFRESH_MS = 1000;
    var YEONGIL_ZONE_SHIP_STATS_SCENARIO_REFRESH_MS = 400;
    var YEONGIL_ZONE_SHIP_STATS_ROUTES = typeof buildYeongilZoneShipStatsRouteDefinitions === "function"
        ? buildYeongilZoneShipStatsRouteDefinitions()
        : [];

    function showYeongilZoneShipStats() {
        refreshYeongilZoneShipStats();
        var modal = document.getElementById("yeongilZoneShipStatsModal");
        if (modal) {
            modal.classList.add("open");
        }
        setupYeongilZoneShipStatsDrag();
        resetYeongilZoneShipStatsWindowPosition();
        startYeongilZoneShipStatsTimer();
    }

    function closeYeongilZoneShipStats() {
        stopYeongilZoneShipStatsTimer();
        var modal = document.getElementById("yeongilZoneShipStatsModal");
        if (modal) {
            modal.classList.remove("open");
        }
    }

    function showYeongilMilitaryCargoStats() {
        refreshYeongilMilitaryCargoStats();
        var modal = document.getElementById("yeongilCargoStatsModal");
        if (modal) {
            modal.classList.add("open");
        }
        setupYeongilCargoStatsDrag();
        resetYeongilCargoStatsWindowPosition();
        startYeongilCargoStatsTimer();
    }

    function closeYeongilMilitaryCargoStats() {
        stopYeongilCargoStatsTimer();
        var modal = document.getElementById("yeongilCargoStatsModal");
        if (modal) {
            modal.classList.remove("open");
        }
    }

    function startYeongilCargoStatsTimer() {
        stopYeongilCargoStatsTimer();
        scheduleYeongilCargoStatsRefresh();
    }

    function stopYeongilCargoStatsTimer() {
        if (yeongilCargoStatsTimer) {
            window.clearTimeout(yeongilCargoStatsTimer);
            yeongilCargoStatsTimer = null;
        }
    }

    function scheduleYeongilCargoStatsRefresh() {
        yeongilCargoStatsTimer = window.setTimeout(function () {
            refreshYeongilMilitaryCargoStats();
            scheduleYeongilCargoStatsRefresh();
        }, resolveYeongilZoneShipStatsRefreshMs());
    }

    function refreshYeongilMilitaryCargoStats(options) {
        var stats = computeYeongilZoneShipStats();
        updateYeongilMilitaryCargoStatsDom(stats.cargo || buildYeongilEmptyCargoStats());
        updateYeongilCargoStatsTimestamp(!!(options && options.manual));
    }

    function refreshYeongilMilitaryCargoStatsFromButton(button) {
        var target = button || (window.event && window.event.currentTarget);
        var originalText = "";
        if (target) {
            originalText = target.getAttribute("data-default-text") || target.textContent || "";
            target.setAttribute("data-default-text", originalText);
            target.disabled = true;
            target.classList.remove("is-refreshed");
            target.classList.add("is-refreshing");
            target.textContent = "\uAC31\uC2E0 \uC911...";
        }
        refreshYeongilMilitaryCargoStats({ manual: true });
        if (target) {
            window.setTimeout(function () {
                target.disabled = false;
                target.classList.remove("is-refreshing");
                target.classList.add("is-refreshed");
                target.textContent = "\uAC31\uC2E0 \uC644\uB8CC";
                window.setTimeout(function () {
                    target.classList.remove("is-refreshed");
                    target.textContent = originalText;
                }, 650);
            }, 180);
        }
    }

    function startYeongilZoneShipStatsTimer() {
        stopYeongilZoneShipStatsTimer();
        scheduleYeongilZoneShipStatsRefresh();
    }

    function stopYeongilZoneShipStatsTimer() {
        if (yeongilZoneShipStatsTimer) {
            window.clearTimeout(yeongilZoneShipStatsTimer);
            yeongilZoneShipStatsTimer = null;
        }
    }

    function scheduleYeongilZoneShipStatsRefresh() {
        yeongilZoneShipStatsTimer = window.setTimeout(function () {
            refreshYeongilZoneShipStats();
            scheduleYeongilZoneShipStatsRefresh();
        }, resolveYeongilZoneShipStatsRefreshMs());
    }

    function resolveYeongilZoneShipStatsRefreshMs() {
        return isScenarioOneShipMovingForStats()
            ? YEONGIL_ZONE_SHIP_STATS_SCENARIO_REFRESH_MS
            : YEONGIL_ZONE_SHIP_STATS_REFRESH_MS;
    }

    function isScenarioOneFleetMovingForStats() {
        if (!scenarioOneFleetTimer || !scenarioOneFleetShips || !scenarioOneFleetShips.length) {
            return false;
        }
        if (scenarioOneFleetState && scenarioOneFleetState.running) {
            return true;
        }
        for (var i = 0; i < scenarioOneFleetShips.length; i++) {
            if (scenarioOneFleetShips[i].phase === "approach") {
                return true;
            }
        }
        return false;
    }

    function isScenarioOneShipMovingForStats() {
        if (typeof scenarioOneFleetShips !== "undefined" && scenarioOneFleetShips && scenarioOneFleetShips.length) {
            return isScenarioOneFleetMovingForStats();
        }
        return !!scenarioOneShipEntity && !!scenarioOneShipState && !!scenarioOneShipTimer;
    }

    function refreshYeongilZoneShipStats(options) {
        var stats = computeYeongilZoneShipStats();
        updateYeongilZoneShipStatsDom(stats, options || {});
    }

    function refreshYeongilZoneShipStatsFromButton(button) {
        var target = button || (window.event && window.event.currentTarget);
        var originalText = "";
        if (target) {
            originalText = target.getAttribute("data-default-text") || target.textContent || "";
            target.setAttribute("data-default-text", originalText);
            target.disabled = true;
            target.classList.remove("is-refreshed");
            target.classList.add("is-refreshing");
            target.textContent = "\uAC31\uC2E0 \uC911...";
        }
        refreshYeongilZoneShipStats({ manual: true });
        if (target) {
            window.setTimeout(function () {
                target.disabled = false;
                target.classList.remove("is-refreshing");
                target.classList.add("is-refreshed");
                target.textContent = "\uAC31\uC2E0 \uC644\uB8CC";
                window.setTimeout(function () {
                    target.classList.remove("is-refreshed");
                    target.textContent = originalText;
                }, 650);
            }, 180);
        }
    }

    function computeYeongilZoneShipStats() {
        var ships = collectYeongilZoneShipStatsEntries();
        var drones = collectYeongilZoneDroneStatsEntries();
        var waitingRadiusMeters = resolveYeongilZoneStatsRadiusMeters(
            "yeongilWaitingZoneRadiusNm",
            YEONGIL_WAITING_ZONE_DEFAULT_RADIUS_NM
        );
        var safeRadiusMeters = resolveYeongilZoneStatsRadiusMeters(
            "yeongilSafeZoneRadiusNm",
            YEONGIL_SAFE_ZONE_DEFAULT_RADIUS_NM
        );
        var stats = {
            total: ships.length,
            droneTotal: drones.length,
            waitingInside: 0,
            safeInside: 0,
            outsideBoth: 0,
            categories: buildYeongilZoneStatsEmptyCategories(),
            vesselTypes: buildYeongilZoneStatsEmptyVesselTypes(),
            routes: buildYeongilZoneStatsEmptyRoutes(),
            cargo: buildYeongilEmptyCargoStats()
        };

        for (var i = 0; i < ships.length; i++) {
            var ship = ships[i];
            var categoryKey = stats.categories[ship.category] ? ship.category : "other";
            var vesselTypeKey = stats.vesselTypes[ship.vesselType] ? ship.vesselType : "unknown";
            var inWaiting = isYeongilZoneStatsLonLatInside(
                ship.lon,
                ship.lat,
                YEONGIL_WAITING_ZONE_CENTER,
                waitingRadiusMeters
            );
            var inSafe = isYeongilZoneStatsLonLatInside(
                ship.lon,
                ship.lat,
                YEONGIL_SAFE_ZONE_CENTER,
                safeRadiusMeters
            );
            var routeGroup = null;

            stats.categories[categoryKey].total++;
            stats.vesselTypes[vesselTypeKey].total++;
            if (inWaiting) {
                stats.waitingInside++;
                stats.categories[categoryKey].waitingInside++;
                stats.vesselTypes[vesselTypeKey].waitingInside++;
            }
            if (inSafe) {
                stats.safeInside++;
                stats.categories[categoryKey].safeInside++;
                stats.vesselTypes[vesselTypeKey].safeInside++;
            }
            if (!inWaiting && !inSafe) {
                stats.outsideBoth++;
                routeGroup = resolveYeongilZoneStatsRouteGroup(ship);
                if (routeGroup && stats.routes[routeGroup]) {
                    stats.routes[routeGroup].total++;
                    if (stats.routes[routeGroup][vesselTypeKey] != null) {
                        stats.routes[routeGroup][vesselTypeKey]++;
                    }
                }
            }
            accumulateYeongilCargoStats(stats.cargo, ship.cargoItems, inWaiting, inSafe, routeGroup);
        }
        return stats;
    }

    function collectYeongilZoneShipStatsEntries() {
        if (typeof getYeongilTrackableStatsEntries === "function") {
            return getYeongilTrackableStatsEntries().filter(function (entry) {
                return entry.objectType !== "drone";
            });
        }
        return [];
    }

    function collectYeongilZoneDroneStatsEntries() {
        if (typeof listYeongilTrackables !== "function") {
            return [];
        }
        return listYeongilTrackables({
            includeInStats: true,
            objectType: "drone"
        });
    }

    function accumulateYeongilCargoStats(cargoStats, cargoItems, inWaiting, inSafe, routeGroup) {
        var items = normalizeYeongilCargoItems(cargoItems);
        if (!items.length) {
            return;
        }
        var touchedCargoIds = {};
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var bucket = cargoStats[item.cargoId];
            if (!bucket) {
                continue;
            }
            bucket.totalTons += item.tons;
            if (inWaiting) {
                bucket.waitingTons += item.tons;
            }
            if (inSafe) {
                bucket.safeTons += item.tons;
            }
            if (routeGroup) {
                bucket.routeTons += item.tons;
            }
            if (!touchedCargoIds[item.cargoId]) {
                bucket.shipCount += 1;
                touchedCargoIds[item.cargoId] = true;
            }
        }
    }

    function getYeongilZoneStatsEntityPosition(entity) {
        if (!entity || !entity.position) {
            return null;
        }
        if (typeof entity.position.getValue === "function") {
            return entity.position.getValue(Cesium.JulianDate.now());
        }
        return entity.position;
    }

    function getYeongilZoneStatsPropertyValue(entity, key) {
        if (!entity || !entity.properties || !entity.properties[key]) {
            return null;
        }
        var value = entity.properties[key];
        if (value && typeof value.getValue === "function") {
            return value.getValue(Cesium.JulianDate.now());
        }
        return value;
    }

    function getYeongilZoneStatsLonLatFromPosition(position) {
        if (!position) {
            return null;
        }
        if (typeof getLonLatFromCartesian === "function") {
            return getLonLatFromCartesian(position);
        }
        try {
            var cartographic = Cesium.Cartographic.fromCartesian(position);
            if (!cartographic) {
                return null;
            }
            return {
                lon: Cesium.Math.toDegrees(cartographic.longitude),
                lat: Cesium.Math.toDegrees(cartographic.latitude)
            };
        } catch (e) {
            return null;
        }
    }

    function isYeongilZoneStatsLonLatInside(lon, lat, center, radiusMeters) {
        if (typeof lon !== "number" || typeof lat !== "number" || !center) {
            return false;
        }
        var distance = computeYeongilZoneStatsDistanceMeters(center, { lon: lon, lat: lat });
        return distance <= radiusMeters;
    }

    function computeYeongilZoneStatsDistanceMeters(a, b) {
        if (typeof approximateDistanceMeters === "function") {
            return approximateDistanceMeters(a, b);
        }
        if (typeof computeSurfaceDistanceMeters === "function") {
            return computeSurfaceDistanceMeters(a, b);
        }
        var latRad = Cesium.Math.toRadians((a.lat + b.lat) / 2.0);
        var metersPerDegLat = 111132.0;
        var metersPerDegLon = 111320.0 * Math.cos(latRad);
        var dx = (b.lon - a.lon) * metersPerDegLon;
        var dy = (b.lat - a.lat) * metersPerDegLat;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function resolveYeongilZoneStatsRadiusMeters(inputId, fallbackNm) {
        var radiusNm = typeof readNonNegativeNumber === "function"
            ? readNonNegativeNumber(inputId, fallbackNm)
            : fallbackNm;
        if (!radiusNm || radiusNm <= 0) {
            radiusNm = fallbackNm;
        }
        return radiusNm * NAUTICAL_MILE_METERS;
    }

    function resolveYeongilZoneStatsRouteGroup(ship) {
        if (!ship || typeof ship.lon !== "number" || typeof ship.lat !== "number") {
            return null;
        }
        var point = { lon: ship.lon, lat: ship.lat };
        for (var i = 0; i < YEONGIL_ZONE_SHIP_STATS_ROUTES.length; i++) {
            var route = YEONGIL_ZONE_SHIP_STATS_ROUTES[i];
            var distance = computeYeongilZoneStatsRouteDistanceMeters(point, route);
            if (distance <= resolveYeongilZoneStatsRouteWidthMeters(route)) {
                return route.group;
            }
        }
        return null;
    }

    function computeYeongilZoneStatsRouteDistanceMeters(point, route) {
        var coordinates = resolveYeongilZoneStatsRouteCoordinates(route);
        if (!coordinates || coordinates.length < 2) {
            return Number.POSITIVE_INFINITY;
        }
        var minimum = Number.POSITIVE_INFINITY;
        for (var i = 1; i < coordinates.length; i++) {
            minimum = Math.min(
                minimum,
                computeYeongilZoneStatsPointToSegmentDistanceMeters(point, coordinates[i - 1], coordinates[i])
            );
        }
        return minimum;
    }

    function resolveYeongilZoneStatsRouteCoordinates(route) {
        var coordinates = route.coordinates ? route.coordinates.slice() : [];
        if (route.appendWaitingCenter && YEONGIL_WAITING_ZONE_CENTER) {
            coordinates.push({
                lon: YEONGIL_WAITING_ZONE_CENTER.lon,
                lat: YEONGIL_WAITING_ZONE_CENTER.lat
            });
        }
        return coordinates;
    }

    function resolveYeongilZoneStatsRouteWidthMeters(route) {
        var leftNm = typeof readNonNegativeNumber === "function"
            ? readNonNegativeNumber(route.leftInputId, route.defaultWidthNm)
            : route.defaultWidthNm;
        var rightNm = typeof readNonNegativeNumber === "function"
            ? readNonNegativeNumber(route.rightInputId, route.defaultWidthNm)
            : route.defaultWidthNm;
        var widthNm = Math.max(leftNm || 0.0, rightNm || 0.0);
        return widthNm * NAUTICAL_MILE_METERS;
    }

    function computeYeongilZoneStatsPointToSegmentDistanceMeters(point, start, end) {
        var scale = buildYeongilZoneStatsLocalScale(point, start, end);
        var px = point.lon * scale.lon;
        var py = point.lat * scale.lat;
        var ax = start.lon * scale.lon;
        var ay = start.lat * scale.lat;
        var bx = end.lon * scale.lon;
        var by = end.lat * scale.lat;
        var dx = bx - ax;
        var dy = by - ay;
        var lengthSquared = dx * dx + dy * dy;
        if (lengthSquared <= 0.000001) {
            return Math.sqrt((px - ax) * (px - ax) + (py - ay) * (py - ay));
        }
        var t = ((px - ax) * dx + (py - ay) * dy) / lengthSquared;
        t = Math.max(0.0, Math.min(1.0, t));
        var closestX = ax + dx * t;
        var closestY = ay + dy * t;
        return Math.sqrt((px - closestX) * (px - closestX) + (py - closestY) * (py - closestY));
    }

    function buildYeongilZoneStatsLocalScale(point, start, end) {
        var latRad = Cesium.Math.toRadians((point.lat + start.lat + end.lat) / 3.0);
        return {
            lat: 111132.0,
            lon: 111320.0 * Math.cos(latRad)
        };
    }

    function buildYeongilZoneStatsEmptyCategories() {
        return {
            sample: { total: 0, waitingInside: 0, safeInside: 0 },
            ais: { total: 0, waitingInside: 0, safeInside: 0 },
            scenario: { total: 0, waitingInside: 0, safeInside: 0 },
            berthStatic: { total: 0, waitingInside: 0, safeInside: 0 },
            other: { total: 0, waitingInside: 0, safeInside: 0 }
        };
    }

    function buildYeongilZoneStatsEmptyVesselTypes() {
        return {
            passenger: { total: 0, waitingInside: 0, safeInside: 0 },
            cargo: { total: 0, waitingInside: 0, safeInside: 0 },
            unknown: { total: 0, waitingInside: 0, safeInside: 0 }
        };
    }

    function buildYeongilZoneStatsEmptyRoutes() {
        return {
            entry: { total: 0, passenger: 0, cargo: 0, unknown: 0 },
            harborExit: { total: 0, passenger: 0, cargo: 0, unknown: 0 },
            exitSafe: { total: 0, passenger: 0, cargo: 0, unknown: 0 }
        };
    }

    function updateYeongilZoneShipStatsDom(stats, options) {
        setYeongilZoneStatsText("yeongilZoneStatsTotalShips", stats.total);
        setYeongilZoneStatsText("yeongilZoneStatsDroneTotal", stats.droneTotal || 0);
        setYeongilZoneStatsText("yeongilZoneStatsWaitingShips", stats.waitingInside);
        setYeongilZoneStatsText("yeongilZoneStatsSafeShips", stats.safeInside);
        setYeongilZoneStatsText("yeongilZoneStatsOutsideShips", stats.outsideBoth);

        updateYeongilZoneAreaStatsDom(stats);
        updateYeongilZoneRouteStatsDom(stats);
        updateYeongilZoneStatsTimestamp(!!(options && options.manual));

        if (document.getElementById("yeongilCargoStatsModal") && document.getElementById("yeongilCargoStatsModal").classList.contains("open")) {
            updateYeongilMilitaryCargoStatsDom(stats.cargo || buildYeongilEmptyCargoStats());
            updateYeongilCargoStatsTimestamp(false);
        }
    }

    function updateYeongilMilitaryCargoStatsDom(cargoStats) {
        var catalog = getYeongilCargoCatalogSorted();
        var body = document.getElementById("yeongilCargoStatsBody");
        if (!body) {
            return;
        }
        var html = "";
        for (var i = 0; i < catalog.length; i++) {
            var cargo = catalog[i];
            var bucket = cargoStats[cargo.id] || {
                shipCount: 0,
                totalTons: 0,
                waitingTons: 0,
                safeTons: 0,
                routeTons: 0
            };
            html += "<tr>"
                + "<td>" + cargo.label + "</td>"
                + "<td id=\"yeongilCargoStats" + capitalizeYeongilCargoKey(cargo.id) + "Ships\">" + bucket.shipCount + "</td>"
                + "<td id=\"yeongilCargoStats" + capitalizeYeongilCargoKey(cargo.id) + "TotalTons\">" + formatYeongilCargoTons(bucket.totalTons) + "</td>"
                + "<td id=\"yeongilCargoStats" + capitalizeYeongilCargoKey(cargo.id) + "WaitingTons\">" + formatYeongilCargoTons(bucket.waitingTons) + "</td>"
                + "<td id=\"yeongilCargoStats" + capitalizeYeongilCargoKey(cargo.id) + "SafeTons\">" + formatYeongilCargoTons(bucket.safeTons) + "</td>"
                + "<td id=\"yeongilCargoStats" + capitalizeYeongilCargoKey(cargo.id) + "RouteTons\">" + formatYeongilCargoTons(bucket.routeTons) + "</td>"
                + "</tr>";
        }
        body.innerHTML = html;
    }

    function capitalizeYeongilCargoKey(cargoId) {
        if (!cargoId || cargoId.length < 1) {
            return "";
        }
        return cargoId.charAt(0).toUpperCase() + cargoId.slice(1);
    }

    function formatYeongilCargoTons(value) {
        var tons = Number(value);
        if (isNaN(tons) || tons <= 0) {
            return "0.0";
        }
        return tons.toFixed(1);
    }

    function updateYeongilZoneAreaStatsDom(stats) {
        setYeongilZoneStatsText("yeongilAreaStatsWaitingTotal", stats.waitingInside);
        setYeongilZoneStatsText("yeongilAreaStatsSafeTotal", stats.safeInside);
        setYeongilZoneStatsText("yeongilAreaStatsWaitingPassenger", stats.vesselTypes.passenger.waitingInside);
        setYeongilZoneStatsText("yeongilAreaStatsWaitingCargo", stats.vesselTypes.cargo.waitingInside);
        setYeongilZoneStatsText("yeongilAreaStatsSafePassenger", stats.vesselTypes.passenger.safeInside);
        setYeongilZoneStatsText("yeongilAreaStatsSafeCargo", stats.vesselTypes.cargo.safeInside);
    }

    function updateYeongilZoneRouteStatsDom(stats) {
        setYeongilZoneRouteStatsRow("Entry", stats.routes.entry);
        setYeongilZoneRouteStatsRow("HarborExit", stats.routes.harborExit);
        setYeongilZoneRouteStatsRow("ExitSafe", stats.routes.exitSafe);
    }

    function setYeongilZoneRouteStatsRow(prefix, routeStats) {
        setYeongilZoneStatsText("yeongilRouteStats" + prefix + "Total", routeStats.total);
        setYeongilZoneStatsText("yeongilRouteStats" + prefix + "Passenger", routeStats.passenger);
        setYeongilZoneStatsText("yeongilRouteStats" + prefix + "Cargo", routeStats.cargo);
    }

    function setYeongilZoneStatsText(elementId, value) {
        var element = document.getElementById(elementId);
        if (element) {
            element.textContent = String(value);
        }
    }

    function updateYeongilZoneStatsTimestamp(pulse) {
        var element = document.getElementById("yeongilZoneStatsUpdatedAt");
        if (!element) {
            return;
        }
        element.textContent = buildYeongilZoneStatsTimestamp();
        if (pulse) {
            element.classList.remove("stats-updated-pulse");
            void element.offsetWidth;
            element.classList.add("stats-updated-pulse");
        }
    }

    function buildYeongilZoneStatsTimestamp() {
        var now = new Date();
        return padYeongilZoneStatsTime(now.getHours())
            + ":"
            + padYeongilZoneStatsTime(now.getMinutes())
            + ":"
            + padYeongilZoneStatsTime(now.getSeconds());
    }

    function padYeongilZoneStatsTime(value) {
        return value < 10 ? "0" + value : String(value);
    }

    function setupYeongilZoneShipStatsDrag() {
        if (yeongilZoneShipStatsDragBound) {
            return;
        }
        var handle = document.getElementById("yeongilZoneShipStatsDragHandle");
        var popup = document.getElementById("yeongilZoneShipStatsWindow");
        if (!handle || !popup) {
            return;
        }
        handle.addEventListener("mousedown", function (event) {
            if (event.target && event.target.closest && event.target.closest("button")) {
                return;
            }
            yeongilZoneShipStatsDragging = true;
            var rect = popup.getBoundingClientRect();
            yeongilZoneShipStatsDragOffset.x = event.clientX - rect.left;
            yeongilZoneShipStatsDragOffset.y = event.clientY - rect.top;
            popup.classList.add("dragging");
            event.preventDefault();
        });
        document.addEventListener("mousemove", function (event) {
            if (!yeongilZoneShipStatsDragging) {
                return;
            }
            var maxLeft = Math.max(0, window.innerWidth - popup.offsetWidth);
            var maxTop = Math.max(0, window.innerHeight - popup.offsetHeight);
            var left = Math.min(maxLeft, Math.max(0, event.clientX - yeongilZoneShipStatsDragOffset.x));
            var top = Math.min(maxTop, Math.max(0, event.clientY - yeongilZoneShipStatsDragOffset.y));
            popup.style.left = left + "px";
            popup.style.top = top + "px";
            popup.style.right = "auto";
            popup.style.bottom = "auto";
        });
        document.addEventListener("mouseup", function () {
            if (!yeongilZoneShipStatsDragging) {
                return;
            }
            yeongilZoneShipStatsDragging = false;
            popup.classList.remove("dragging");
        });
        yeongilZoneShipStatsDragBound = true;
    }

    function resetYeongilZoneShipStatsWindowPosition() {
        var popup = document.getElementById("yeongilZoneShipStatsWindow");
        if (!popup || popup.style.left) {
            return;
        }
        var left = Math.max(14, Math.round((window.innerWidth - popup.offsetWidth) / 2));
        popup.style.left = left + "px";
        popup.style.top = "96px";
    }

    function updateYeongilCargoStatsTimestamp(pulse) {
        var element = document.getElementById("yeongilCargoStatsUpdatedAt");
        if (!element) {
            return;
        }
        element.textContent = buildYeongilZoneStatsTimestamp();
        if (pulse) {
            element.classList.remove("stats-updated-pulse");
            void element.offsetWidth;
            element.classList.add("stats-updated-pulse");
        }
    }

    function setupYeongilCargoStatsDrag() {
        if (yeongilCargoStatsDragBound) {
            return;
        }
        var handle = document.getElementById("yeongilCargoStatsDragHandle");
        var popup = document.getElementById("yeongilCargoStatsWindow");
        if (!handle || !popup) {
            return;
        }
        handle.addEventListener("mousedown", function (event) {
            if (event.target && event.target.closest && event.target.closest("button")) {
                return;
            }
            yeongilCargoStatsDragging = true;
            var rect = popup.getBoundingClientRect();
            yeongilCargoStatsDragOffset.x = event.clientX - rect.left;
            yeongilCargoStatsDragOffset.y = event.clientY - rect.top;
            popup.classList.add("dragging");
            event.preventDefault();
        });
        document.addEventListener("mousemove", function (event) {
            if (!yeongilCargoStatsDragging) {
                return;
            }
            var maxLeft = Math.max(0, window.innerWidth - popup.offsetWidth);
            var maxTop = Math.max(0, window.innerHeight - popup.offsetHeight);
            var left = Math.min(maxLeft, Math.max(0, event.clientX - yeongilCargoStatsDragOffset.x));
            var top = Math.min(maxTop, Math.max(0, event.clientY - yeongilCargoStatsDragOffset.y));
            popup.style.left = left + "px";
            popup.style.top = top + "px";
            popup.style.right = "auto";
            popup.style.bottom = "auto";
        });
        document.addEventListener("mouseup", function () {
            if (!yeongilCargoStatsDragging) {
                return;
            }
            yeongilCargoStatsDragging = false;
            popup.classList.remove("dragging");
        });
        yeongilCargoStatsDragBound = true;
    }

    function resetYeongilCargoStatsWindowPosition() {
        var popup = document.getElementById("yeongilCargoStatsWindow");
        if (!popup || popup.style.left) {
            return;
        }
        var left = Math.max(14, Math.round((window.innerWidth - popup.offsetWidth) / 2));
        popup.style.left = left + "px";
        popup.style.top = "120px";
    }

/**************************************************************************
 * YEONGIL ZONE SHIP STATS END
 **************************************************************************/
