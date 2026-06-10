/**************************************************************************
 * YEONGIL TRACKABLE REGISTRY START
 * - 영일만 시나리오/통계/팝업이 공유하는 추적 객체 단일 등록소
 * - Cesium entity 전체 스캔 대신 명시 등록(includeInStats)만 집계
 * - 군수물자(cargoItems) 스키마는 통계·팝업·추후 다중 시나리오가 동일 참조
 **************************************************************************/

    var yeongilTrackableRegistry = {};

    var YEONGIL_TRACKABLE_OBJECT_TYPE_CATALOG = {
        ship: { id: "ship", label: "선박" },
        drone: { id: "drone", label: "드론" }
    };
    var YEONGIL_TRACKABLE_CATEGORY_CATALOG = {
        scenario: { id: "scenario", label: "시나리오" },
        berthStatic: { id: "berthStatic", label: "정박 배경" },
        sample: { id: "sample", label: "샘플" },
        ais: { id: "ais", label: "AIS" },
        drone: { id: "drone", label: "드론" },
        other: { id: "other", label: "기타" }
    };
    var YEONGIL_TRACKABLE_VESSEL_TYPE_CATALOG = {
        passenger: { id: "passenger", label: "일반/여객" },
        cargo: { id: "cargo", label: "화물/작업" },
        unknown: { id: "unknown", label: "미분류" }
    };

    /**
     * 군수물자 분류 카탈로그. UI 라벨·통계 키·추후 필터 확장의 기준.
     */
    var YEONGIL_MILITARY_CARGO_CATALOG = {
        ammunition: { id: "ammunition", label: "탄약", unit: "tons", sortOrder: 1 },
        fuel: { id: "fuel", label: "유류", unit: "tons", sortOrder: 2 },
        medical: { id: "medical", label: "의료물자", unit: "tons", sortOrder: 3 },
        rations: { id: "rations", label: "군수품/식량", unit: "tons", sortOrder: 4 },
        communications: { id: "communications", label: "통신장비", unit: "tons", sortOrder: 5 },
        vehicles: { id: "vehicles", label: "차량/장비", unit: "tons", sortOrder: 6 }
    };

    var YEONGIL_TRACKABLE_DEFAULT_INCLUDE_SAMPLE = false;
    var YEONGIL_TRACKABLE_DEFAULT_INCLUDE_AIS = false;

    function registerYeongilTrackable(record) {
        if (!record || !record.id) {
            return null;
        }
        var normalized = normalizeYeongilTrackableRecord(record);
        yeongilTrackableRegistry[normalized.id] = normalized;
        if (normalized.entity) {
            stampYeongilTrackableEntity(normalized.entity, normalized);
        }
        return normalized;
    }

    function registerYeongilScenarioShipTrackable(record) {
        if (!record || !record.id) {
            return null;
        }
        var entity = record.entity || null;
        return registerYeongilTrackable({
            id: record.id,
            objectType: "ship",
            category: "scenario",
            label: record.label || record.id,
            vesselType: record.vesselType || "cargo",
            includeInStats: record.includeInStats !== false,
            entity: entity,
            getPosition: typeof record.getPosition === "function"
                ? record.getPosition
                : (entity ? function () {
                    return getYeongilTrackableEntityPosition(entity);
                } : null),
            isVisible: typeof record.isVisible === "function"
                ? record.isVisible
                : (entity ? function () {
                    return !!entity && entity.show !== false;
                } : null),
            cargoItems: record.cargoItems || [],
            metadata: record.metadata || {},
            popupFields: Array.isArray(record.popupFields) ? record.popupFields : []
        });
    }

    function unregisterYeongilTrackable(trackableId) {
        if (!trackableId || !yeongilTrackableRegistry[trackableId]) {
            return;
        }
        delete yeongilTrackableRegistry[trackableId];
    }

    function updateYeongilTrackableCargoItems(trackableId, cargoItems) {
        var trackable = getYeongilTrackableById(trackableId);
        if (!trackable) {
            return null;
        }
        trackable.cargoItems = normalizeYeongilCargoItems(cargoItems);
        return trackable;
    }

    function unregisterYeongilTrackablesByPrefix(idPrefix) {
        if (!idPrefix) {
            return;
        }
        for (var key in yeongilTrackableRegistry) {
            if (yeongilTrackableRegistry.hasOwnProperty(key) && key.indexOf(idPrefix) === 0) {
                delete yeongilTrackableRegistry[key];
            }
        }
    }

    function getYeongilTrackableById(trackableId) {
        return trackableId ? yeongilTrackableRegistry[trackableId] || null : null;
    }

    function getYeongilTrackableByEntity(entity) {
        if (!entity) {
            return null;
        }
        var trackableId = resolveYeongilTrackableIdFromEntity(entity);
        if (trackableId) {
            return getYeongilTrackableById(trackableId);
        }
        if (entity.id) {
            return getYeongilTrackableById(entity.id);
        }
        return null;
    }

    function listYeongilTrackables(filter) {
        var options = filter || {};
        var list = [];
        for (var key in yeongilTrackableRegistry) {
            if (!yeongilTrackableRegistry.hasOwnProperty(key)) {
                continue;
            }
            var item = yeongilTrackableRegistry[key];
            if (options.includeInStats === true && !item.includeInStats) {
                continue;
            }
            if (options.objectType && item.objectType !== options.objectType) {
                continue;
            }
            if (options.category && item.category !== options.category) {
                continue;
            }
            if (item.isVisible && item.isVisible() === false) {
                continue;
            }
            list.push(item);
        }
        return list;
    }

    function getYeongilTrackableStatsEntries() {
        var trackables = listYeongilTrackables({ includeInStats: true });
        var entries = [];
        for (var i = 0; i < trackables.length; i++) {
            var entry = buildYeongilTrackableStatsEntry(trackables[i]);
            if (entry) {
                entries.push(entry);
            }
        }
        return entries;
    }

    function buildYeongilTrackableStatsEntry(trackable) {
        var position = resolveYeongilTrackablePosition(trackable);
        var lonLat = getYeongilTrackableLonLatFromPosition(position);
        if (!lonLat) {
            return null;
        }
        return {
            id: trackable.id,
            objectType: trackable.objectType,
            category: trackable.category,
            label: trackable.label,
            vesselType: trackable.vesselType || "unknown",
            cargoItems: normalizeYeongilCargoItems(trackable.cargoItems),
            lon: lonLat.lon,
            lat: lonLat.lat
        };
    }

    function normalizeYeongilTrackableRecord(record) {
        var objectType = normalizeYeongilTrackableObjectType(record.objectType);
        var category = normalizeYeongilTrackableCategory(record.category, objectType);
        var vesselType = normalizeYeongilTrackableVesselType(record.vesselType);
        return {
            id: String(record.id),
            objectType: objectType,
            category: category,
            label: record.label || record.id,
            vesselType: vesselType,
            includeInStats: record.includeInStats === true,
            entity: record.entity || null,
            getPosition: typeof record.getPosition === "function" ? record.getPosition : null,
            isVisible: typeof record.isVisible === "function" ? record.isVisible : null,
            cargoItems: normalizeYeongilCargoItems(record.cargoItems),
            metadata: record.metadata || {},
            popupFields: Array.isArray(record.popupFields) ? record.popupFields : []
        };
    }

    function normalizeYeongilTrackableObjectType(objectType) {
        return YEONGIL_TRACKABLE_OBJECT_TYPE_CATALOG[objectType] ? objectType : "ship";
    }

    function normalizeYeongilTrackableCategory(category, objectType) {
        if (objectType === "drone") {
            return "drone";
        }
        return YEONGIL_TRACKABLE_CATEGORY_CATALOG[category] ? category : "other";
    }

    function normalizeYeongilTrackableVesselType(vesselType) {
        return YEONGIL_TRACKABLE_VESSEL_TYPE_CATALOG[vesselType] ? vesselType : "unknown";
    }

    function getYeongilTrackableObjectTypeLabel(objectType) {
        var normalized = normalizeYeongilTrackableObjectType(objectType);
        return YEONGIL_TRACKABLE_OBJECT_TYPE_CATALOG[normalized].label;
    }

    function getYeongilTrackableCategoryLabel(category) {
        var normalized = YEONGIL_TRACKABLE_CATEGORY_CATALOG[category] ? category : "other";
        return YEONGIL_TRACKABLE_CATEGORY_CATALOG[normalized].label;
    }

    function getYeongilTrackableVesselTypeLabel(vesselType) {
        var normalized = normalizeYeongilTrackableVesselType(vesselType);
        return YEONGIL_TRACKABLE_VESSEL_TYPE_CATALOG[normalized].label;
    }

    function getYeongilMilitaryCargoSortOrder(cargoId) {
        if (!cargoId || !YEONGIL_MILITARY_CARGO_CATALOG[cargoId]) {
            return 99;
        }
        return YEONGIL_MILITARY_CARGO_CATALOG[cargoId].sortOrder || 99;
    }

    function sortYeongilCargoItemsByMilitaryPriority(cargoItems) {
        var items = normalizeYeongilCargoItems(cargoItems);
        items.sort(function (a, b) {
            var orderDiff = getYeongilMilitaryCargoSortOrder(a.cargoId) - getYeongilMilitaryCargoSortOrder(b.cargoId);
            if (orderDiff !== 0) {
                return orderDiff;
            }
            return a.priority - b.priority;
        });
        for (var i = 0; i < items.length; i++) {
            items[i].priority = i + 1;
        }
        return items;
    }

    function normalizeYeongilCargoItems(cargoItems) {
        var normalized = [];
        if (!cargoItems || !cargoItems.length) {
            return normalized;
        }
        for (var i = 0; i < cargoItems.length; i++) {
            var item = cargoItems[i];
            if (!item) {
                continue;
            }
            var cargoId = item.cargoId || item.id;
            if (!cargoId || !YEONGIL_MILITARY_CARGO_CATALOG[cargoId]) {
                continue;
            }
            var tons = Number(item.tons);
            if (isNaN(tons) || tons < 0) {
                tons = 0;
            }
            var priority = Number(item.priority);
            if (isNaN(priority) || priority < 1) {
                priority = 99;
            }
            normalized.push({
                cargoId: cargoId,
                tons: tons,
                priority: priority
            });
        }
        return normalized;
    }

    function stampYeongilTrackableEntity(entity, record) {
        if (!entity || !record) {
            return;
        }
        entity.properties = entity.properties || {};
        entity.properties.trackableId = record.id;
        entity.properties.trackableType = record.objectType;
        entity.properties.trackableCategory = record.category;
        if (record.objectType === "drone") {
            entity.arcticDroneId = record.id;
        }
    }

    function resolveYeongilTrackableIdFromEntity(entity) {
        if (!entity) {
            return null;
        }
        if (entity.arcticDroneId) {
            return entity.arcticDroneId;
        }
        var props = entity.properties;
        if (!props) {
            return null;
        }
        var value = props.trackableId;
        if (value && typeof value.getValue === "function") {
            return value.getValue(Cesium.JulianDate.now());
        }
        return value || null;
    }

    function resolveYeongilTrackablePosition(trackable) {
        if (!trackable) {
            return null;
        }
        if (typeof trackable.getPosition === "function") {
            return trackable.getPosition();
        }
        if (trackable.entity) {
            return getYeongilTrackableEntityPosition(trackable.entity);
        }
        return null;
    }

    function getYeongilTrackableEntityPosition(entity) {
        if (!entity || !entity.position) {
            return null;
        }
        if (typeof entity.position.getValue === "function") {
            return entity.position.getValue(Cesium.JulianDate.now());
        }
        return entity.position;
    }

    function getYeongilTrackableLonLatFromPosition(position) {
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

    function buildYeongilEmptyCargoStats() {
        var stats = {};
        for (var key in YEONGIL_MILITARY_CARGO_CATALOG) {
            if (!YEONGIL_MILITARY_CARGO_CATALOG.hasOwnProperty(key)) {
                continue;
            }
            stats[key] = {
                shipCount: 0,
                totalTons: 0,
                waitingTons: 0,
                safeTons: 0,
                routeTons: 0
            };
        }
        return stats;
    }

    function getYeongilCargoCatalogSorted() {
        var list = [];
        for (var key in YEONGIL_MILITARY_CARGO_CATALOG) {
            if (YEONGIL_MILITARY_CARGO_CATALOG.hasOwnProperty(key)) {
                list.push(YEONGIL_MILITARY_CARGO_CATALOG[key]);
            }
        }
        list.sort(function (a, b) {
            return (a.sortOrder || 99) - (b.sortOrder || 99);
        });
        return list;
    }

    function getYeongilTrackablePrimaryCargoLabel(cargoItems) {
        var items = sortYeongilCargoItemsByMilitaryPriority(cargoItems);
        if (!items.length) {
            return "-";
        }
        var top = items[0];
        var catalog = YEONGIL_MILITARY_CARGO_CATALOG[top.cargoId];
        return catalog ? catalog.label : top.cargoId;
    }

    function buildYeongilScenarioOneCargoItems() {
        return [
            { cargoId: "ammunition", tons: 420, priority: 1 },
            { cargoId: "medical", tons: 85, priority: 2 },
            { cargoId: "fuel", tons: 210, priority: 3 }
        ];
    }

    function buildYeongilBerthStaticCargoItems(definition) {
        var byZone = {
            "zone1-priority-small": [
                { cargoId: "medical", tons: 36, priority: 1 },
                { cargoId: "communications", tons: 12, priority: 2 }
            ],
            "zone2-small-medium-a": [
                { cargoId: "rations", tons: 28, priority: 1 }
            ],
            "zone2-small-medium-b": [
                { cargoId: "fuel", tons: 54, priority: 1 },
                { cargoId: "vehicles", tons: 18, priority: 2 }
            ],
            "zone3-medium-general-a": [
                { cargoId: "ammunition", tons: 160, priority: 1 },
                { cargoId: "fuel", tons: 72, priority: 2 }
            ],
            "zone3-medium-general-b": [
                { cargoId: "medical", tons: 44, priority: 1 },
                { cargoId: "rations", tons: 31, priority: 2 }
            ],
            "zone4-heavy-large-a": [
                { cargoId: "ammunition", tons: 520, priority: 1 },
                { cargoId: "vehicles", tons: 96, priority: 2 }
            ],
            "zone4-heavy-large-b": [
                { cargoId: "rations", tons: 88, priority: 1 },
                { cargoId: "communications", tons: 24, priority: 2 },
                { cargoId: "fuel", tons: 140, priority: 3 }
            ]
        };
        return byZone[definition.id] || [
            { cargoId: "rations", tons: 20, priority: 1 }
        ];
    }

    function syncYeongilTrackableSampleFleet() {
        unregisterYeongilTrackablesByPrefix("sample-ship-");
        if (!YEONGIL_TRACKABLE_DEFAULT_INCLUDE_SAMPLE || !shipFleet || !shipFleet.length) {
            return;
        }
        for (var i = 0; i < shipFleet.length; i++) {
            var ship = shipFleet[i];
            if (!ship || !ship.position) {
                continue;
            }
            registerYeongilTrackable({
                id: "sample-ship-" + i,
                objectType: "ship",
                category: "sample",
                label: "샘플 선박 #" + (i + 1),
                vesselType: "unknown",
                includeInStats: true,
                getPosition: (function (target) {
                    return function () {
                        return target.position;
                    };
                })(ship)
            });
        }
    }

    function syncYeongilTrackableAisFleet() {
        unregisterYeongilTrackablesByPrefix("ais-ship-");
        if (!YEONGIL_TRACKABLE_DEFAULT_INCLUDE_AIS || !aisShipById) {
            return;
        }
        for (var key in aisShipById) {
            if (!aisShipById.hasOwnProperty(key)) {
                continue;
            }
            var current = aisShipById[key];
            if (!current || !current.position) {
                continue;
            }
            registerYeongilTrackable({
                id: "ais-ship-" + key,
                objectType: "ship",
                category: "ais",
                label: current.data && current.data.name ? current.data.name : key,
                vesselType: "unknown",
                includeInStats: true,
                getPosition: (function (target) {
                    return function () {
                        return target.position;
                    };
                })(current),
                metadata: { vesselId: key }
            });
        }
    }

/**************************************************************************
 * YEONGIL TRACKABLE REGISTRY END
 **************************************************************************/
