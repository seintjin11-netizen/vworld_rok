/**************************************************************************
 * YEONGIL TRACKABLE POPUP START
 * - 레지스트리 기반 통합 pick handler (선박/드론 더블클릭 팝업)
 * - objectType에 따라 상세 UI 분기
 **************************************************************************/

    var yeongilTrackablePickHandler = null;
    var yeongilTrackableSelectedId = null;
    var yeongilTrackableHighlightedEntity = null;
    var yeongilTrackablePopupZIndex = 60;
    var yeongilTrackablePopupTimer = null;
    var yeongilTrackablePopupRefreshId = null;
    var yeongilTrackablePopupRefreshType = null;
    var YEONGIL_TRACKABLE_POPUP_REFRESH_MS = 500;

    function nextYeongilTrackablePopupZIndex() {
        yeongilTrackablePopupZIndex += 1;
        return yeongilTrackablePopupZIndex;
    }

    function ensureYeongilTrackablePickHandler() {
        if (yeongilTrackablePickHandler || !viewer || !viewer.scene || !viewer.scene.canvas || !Cesium.ScreenSpaceEventHandler) {
            return;
        }
        yeongilTrackablePickHandler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
        yeongilTrackablePickHandler.setInputAction(function (movement) {
            var trackable = findPickedYeongilTrackable(movement.position);
            if (trackable) {
                selectYeongilTrackable(trackable.id, false);
            } else {
                clearYeongilTrackableSelection();
            }
        }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

        if (Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK) {
            yeongilTrackablePickHandler.setInputAction(function (movement) {
                var trackable = findPickedYeongilTrackable(movement.position);
                if (trackable) {
                    selectYeongilTrackable(trackable.id, true);
                } else {
                    clearYeongilTrackableSelection();
                }
            }, Cesium.ScreenSpaceEventType.LEFT_DOUBLE_CLICK);
        }
    }

    function findPickedYeongilTrackable(windowPosition) {
        if (!viewer || !viewer.scene || !windowPosition) {
            return null;
        }
        var pickedList = [];
        try {
            pickedList = viewer.scene.drillPick ? viewer.scene.drillPick(windowPosition, 16) : [viewer.scene.pick(windowPosition)];
        } catch (e) {
            pickedList = [];
        }
        for (var i = 0; i < pickedList.length; i++) {
            var candidate = pickedList[i];
            var entity = candidate && (candidate.id || (candidate.primitive && candidate.primitive.id));
            if (!entity) {
                continue;
            }
            var trackable = getYeongilTrackableByEntity(entity);
            if (trackable) {
                return trackable;
            }
        }
        return null;
    }

    function isYeongilTrackablePickTarget(windowPosition) {
        return !!findPickedYeongilTrackable(windowPosition);
    }

    function selectYeongilTrackable(trackableId, showPopup) {
        var trackable = getYeongilTrackableById(trackableId);
        if (!trackable) {
            return;
        }
        yeongilTrackableSelectedId = trackableId;
        applyYeongilTrackableSelectionVisuals(trackableId);
        if (showPopup) {
            showYeongilTrackableDetailPopup(trackable);
        }
        requestSceneRender();
    }

    function resolveYeongilTrackableTrailEntity(trackable) {
        if (!trackable || !trackable.metadata) {
            return null;
        }
        return trackable.metadata.trailEntity || null;
    }

    function hideAllYeongilScenarioTrails() {
        if (typeof scenarioOneFleetShips !== "undefined" && scenarioOneFleetShips && scenarioOneFleetShips.length) {
            for (var i = 0; i < scenarioOneFleetShips.length; i++) {
                var shipState = scenarioOneFleetShips[i];
                if (!shipState || !shipState.trailEntity) {
                    continue;
                }
                shipState.trailEntity.show = false;
                if (shipState.trailEntity.polyline) {
                    shipState.trailEntity.polyline.width = 2;
                }
            }
            return;
        }
        if (!viewer || !viewer.entities) {
            return;
        }
        var entities = viewer.entities.values;
        for (var j = 0; j < entities.length; j++) {
            var entity = entities[j];
            if (entity && entity.id && entity.id.indexOf("scenario-one-trail-") === 0) {
                entity.show = false;
                if (entity.polyline) {
                    entity.polyline.width = 2;
                }
            }
        }
    }

    function applyYeongilTrackableSelectionVisuals(trackableId) {
        hideAllYeongilScenarioTrails();
        clearYeongilTrackableHighlight();

        if (!trackableId) {
            return;
        }

        var trackable = getYeongilTrackableById(trackableId);
        if (!trackable) {
            return;
        }

        var trailEntity = resolveYeongilTrackableTrailEntity(trackable);
        if (trailEntity) {
            trailEntity.show = true;
            if (trailEntity.polyline) {
                trailEntity.polyline.width = 3;
            }
        }

        if (trackable.entity) {
            highlightYeongilTrackableEntity(trackable.entity, true);
            yeongilTrackableHighlightedEntity = trackable.entity;
        }
    }

    function clearYeongilTrackableHighlight() {
        if (yeongilTrackableHighlightedEntity) {
            highlightYeongilTrackableEntity(yeongilTrackableHighlightedEntity, false);
            yeongilTrackableHighlightedEntity = null;
        }
    }

    function highlightYeongilTrackableEntity(entity, on) {
        if (!entity || !entity.model) {
            return;
        }
        if (on) {
            entity.model.silhouetteColor = Cesium.Color.fromCssColorString("#8ecae6");
            entity.model.silhouetteSize = 1.5;
            if (entity.label) {
                entity.label.fillColor = Cesium.Color.fromCssColorString("#e8f7ff");
            }
        } else {
            entity.model.silhouetteColor = undefined;
            entity.model.silhouetteSize = 0.0;
            if (entity.label) {
                entity.label.fillColor = Cesium.Color.WHITE;
            }
        }
    }

    function clearYeongilTrackableSelection() {
        yeongilTrackableSelectedId = null;
        hideAllYeongilScenarioTrails();
        clearYeongilTrackableHighlight();
        requestSceneRender();
    }

    function showYeongilTrackableDetailPopup(trackable) {
        if (!trackable) {
            return;
        }
        if (trackable.objectType === "drone") {
            showYeongilDroneDetailPopup(trackable);
            return;
        }
        showYeongilShipDetailPopup(trackable);
    }

    function showYeongilShipDetailPopup(trackable) {
        var modal = ensureYeongilTrackableDetailModal(trackable.id, "ship");
        if (!modal) {
            return;
        }
        renderYeongilShipDetailPopupContent(modal, trackable);
        modal.classList.add("open");
        bringYeongilTrackableModalToFront(modal);
        enableYeongilTrackableModalDrag(modal.id);
        startYeongilTrackablePopupRefresh(trackable.id, "ship");
    }

    function showYeongilDroneDetailPopup(trackable) {
        var modal = ensureYeongilTrackableDetailModal(trackable.id, "drone");
        if (!modal) {
            return;
        }
        renderYeongilDroneDetailPopupContent(modal, trackable);
        modal.classList.add("open");
        bringYeongilTrackableModalToFront(modal);
        enableYeongilTrackableModalDrag(modal.id);
        startYeongilTrackablePopupRefresh(trackable.id, "drone");
    }

    function startYeongilTrackablePopupRefresh(trackableId, objectType) {
        stopYeongilTrackablePopupRefresh();
        if (!trackableId) {
            return;
        }
        yeongilTrackablePopupRefreshId = trackableId;
        yeongilTrackablePopupRefreshType = objectType || "ship";
        yeongilTrackablePopupTimer = window.setInterval(function () {
            refreshYeongilTrackableDetailPopup(yeongilTrackablePopupRefreshId, yeongilTrackablePopupRefreshType);
        }, YEONGIL_TRACKABLE_POPUP_REFRESH_MS);
    }

    function stopYeongilTrackablePopupRefresh() {
        if (yeongilTrackablePopupTimer) {
            window.clearInterval(yeongilTrackablePopupTimer);
            yeongilTrackablePopupTimer = null;
        }
        yeongilTrackablePopupRefreshId = null;
        yeongilTrackablePopupRefreshType = null;
    }

    function refreshYeongilTrackableDetailPopup(trackableId, objectType) {
        if (!trackableId) {
            return;
        }
        var modal = document.getElementById(buildYeongilTrackableModalId(trackableId));
        if (!modal || !modal.classList.contains("open")) {
            stopYeongilTrackablePopupRefresh();
            return;
        }
        var trackable = typeof getYeongilTrackableById === "function"
            ? getYeongilTrackableById(trackableId)
            : null;
        if (!trackable) {
            return;
        }
        if (objectType === "drone" || trackable.objectType === "drone") {
            renderYeongilDroneDetailPopupContent(modal, trackable);
        } else {
            renderYeongilShipDetailPopupContent(modal, trackable);
        }
    }

    function ensureYeongilTrackableDetailModal(trackableId, objectType) {
        var modalId = buildYeongilTrackableModalId(trackableId);
        var modal = document.getElementById(modalId);
        if (modal) {
            return modal;
        }
        var badge = objectType === "drone" ? "DRONE DETAIL" : "VESSEL DETAIL";
        modal = document.createElement("div");
        modal.id = modalId;
        modal.className = "ais-modal-backdrop floating-ship-modal yeongil-trackable-detail-floating";
        modal.dataset.trackableId = trackableId || "";
        modal.innerHTML =
            "<div class=\"ais-modal ais-detail-modal yeongil-trackable-detail-modal\">"
            + "<div class=\"ais-modal-header\">"
            + "<div><small>" + badge + "</small>"
            + "<h2 class=\"ais-modal-title yeongil-trackable-detail-title\">객체 정보</h2></div>"
            + "<button class=\"ais-modal-close\" type=\"button\" aria-label=\"상세 닫기\">×</button>"
            + "</div>"
            + "<div class=\"ais-detail-grid yeongil-trackable-detail-body\"></div>"
            + "</div>";
        document.body.appendChild(modal);

        var closeButton = modal.querySelector(".ais-modal-close");
        if (closeButton) {
            closeButton.addEventListener("click", function () {
                closeYeongilTrackableDetailPopup(trackableId);
            });
        }
        placeYeongilTrackableModalPanel(modal);
        enableYeongilTrackableModalDrag(modal.id);
        return modal;
    }

    function renderYeongilShipDetailPopupContent(modal, trackable) {
        var title = modal.querySelector(".yeongil-trackable-detail-title");
        var body = modal.querySelector(".yeongil-trackable-detail-body");
        if (!title || !body) {
            return;
        }
        var position = resolveYeongilTrackablePosition(trackable);
        var lonLat = getYeongilTrackableLonLatFromPosition(position);
        title.textContent = trackable.label || trackable.id;

        var fields = [
            ["추적 ID", trackable.id],
            ["객체 유형", "선박"],
            ["분류", resolveYeongilTrackableCategoryLabel(trackable.category)],
            ["선종", resolveYeongilTrackableVesselTypeLabel(trackable.vesselType)],
            ["출발지", trackable.metadata && trackable.metadata.origin ? trackable.metadata.origin : "-"],
            ["시나리오", trackable.metadata && trackable.metadata.scenario ? trackable.metadata.scenario : "-"],
            ["우선 화물", getYeongilTrackablePrimaryCargoLabel(trackable.cargoItems)],
            ["경도", lonLat ? lonLat.lon.toFixed(6) : "-"],
            ["위도", lonLat ? lonLat.lat.toFixed(6) : "-"]
        ];

        if (trackable.popupFields && trackable.popupFields.length) {
            for (var i = 0; i < trackable.popupFields.length; i++) {
                fields.push(trackable.popupFields[i]);
            }
        }

        var html = "";
        for (var j = 0; j < fields.length; j++) {
            html += buildYeongilTrackableDetailItem(fields[j][0], fields[j][1]);
        }
        html += buildYeongilCargoDetailSection(trackable.cargoItems);
        html += "<div class=\"ais-detail-actions\">"
            + "<button type=\"button\" class=\"yeongil-trackable-move-button\">객체로 이동</button>"
            + "</div>";
        body.innerHTML = html;

        var moveButton = body.querySelector(".yeongil-trackable-move-button");
        if (moveButton) {
            moveButton.addEventListener("click", function () {
                moveToYeongilTrackable(trackable.id);
            });
        }
    }

    function renderYeongilDroneDetailPopupContent(modal, trackable) {
        var title = modal.querySelector(".yeongil-trackable-detail-title");
        var body = modal.querySelector(".yeongil-trackable-detail-body");
        if (!title || !body) {
            return;
        }
        var position = resolveYeongilTrackablePosition(trackable);
        var lonLat = getYeongilTrackableLonLatFromPosition(position);
        var altitude = "-";
        if (position) {
            try {
                var cartographic = Cesium.Cartographic.fromCartesian(position);
                if (cartographic) {
                    altitude = Math.round(cartographic.height) + " m";
                }
            } catch (e) {
                altitude = "-";
            }
        }
        title.textContent = trackable.label || trackable.id;

        var fields = [
            ["추적 ID", trackable.id],
            ["객체 유형", "드론"],
            ["분류", resolveYeongilTrackableCategoryLabel(trackable.category)],
            ["임무", trackable.metadata && trackable.metadata.mission ? trackable.metadata.mission : "정찰/감시"],
            ["경도", lonLat ? lonLat.lon.toFixed(6) : "-"],
            ["위도", lonLat ? lonLat.lat.toFixed(6) : "-"],
            ["고도", altitude]
        ];
        if (trackable.popupFields && trackable.popupFields.length) {
            for (var i = 0; i < trackable.popupFields.length; i++) {
                fields.push(trackable.popupFields[i]);
            }
        }

        var html = "";
        for (var j = 0; j < fields.length; j++) {
            html += buildYeongilTrackableDetailItem(fields[j][0], fields[j][1]);
        }
        html += "<div class=\"ais-detail-actions\">"
            + "<button type=\"button\" class=\"yeongil-trackable-move-button\">드론으로 이동</button>"
            + "</div>";
        body.innerHTML = html;

        var moveButton = body.querySelector(".yeongil-trackable-move-button");
        if (moveButton) {
            moveButton.addEventListener("click", function () {
                moveToYeongilTrackable(trackable.id);
            });
        }
    }

    function buildYeongilCargoDetailSection(cargoItems) {
        var items = normalizeYeongilCargoItems(cargoItems);
        if (!items.length) {
            return "<div class=\"yeongil-cargo-detail-empty\">등록된 군수물자 정보가 없습니다.</div>";
        }
        items.sort(function (a, b) {
            return a.priority - b.priority;
        });
        var html = "<div class=\"yeongil-cargo-detail-section\">"
            + "<h3>군수물자 적재</h3>"
            + "<table class=\"track-history-table yeongil-cargo-detail-table\">"
            + "<thead><tr><th>우선순위</th><th>물자</th><th>톤수</th></tr></thead><tbody>";
        for (var i = 0; i < items.length; i++) {
            var item = items[i];
            var catalog = YEONGIL_MILITARY_CARGO_CATALOG[item.cargoId];
            html += "<tr>"
                + "<td>" + item.priority + "</td>"
                + "<td>" + yeongilTrackableEscapeHtml(catalog ? catalog.label : item.cargoId) + "</td>"
                + "<td>" + item.tons.toFixed(1) + " t</td>"
                + "</tr>";
        }
        html += "</tbody></table></div>";
        return html;
    }

    function buildYeongilTrackableDetailItem(label, value) {
        return "<div class=\"ais-detail-item\"><span>"
            + yeongilTrackableEscapeHtml(label)
            + "</span><strong>"
            + yeongilTrackableEscapeHtml(formatYeongilTrackableValue(value))
            + "</strong></div>";
    }

    function formatYeongilTrackableValue(value) {
        if (typeof value === "function") {
            try {
                value = value();
            } catch (e) {
                value = "-";
            }
        }
        if (value === null || typeof value === "undefined" || value === "") {
            return "-";
        }
        return String(value);
    }

    function resolveYeongilTrackableCategoryLabel(category) {
        if (typeof getYeongilTrackableCategoryLabel === "function") {
            return getYeongilTrackableCategoryLabel(category);
        }
        var labels = {
            scenario: "시나리오",
            berthStatic: "정박 배경",
            sample: "샘플",
            ais: "AIS",
            drone: "드론"
        };
        return labels[category] || category || "-";
    }

    function resolveYeongilTrackableVesselTypeLabel(vesselType) {
        if (typeof getYeongilTrackableVesselTypeLabel === "function") {
            return getYeongilTrackableVesselTypeLabel(vesselType);
        }
        if (vesselType === "cargo") {
            return "화물/작업";
        }
        if (vesselType === "passenger") {
            return "일반/여객";
        }
        return "미분류";
    }

    function moveToYeongilTrackable(trackableId) {
        var trackable = getYeongilTrackableById(trackableId);
        if (!trackable || !viewer || !viewer.camera) {
            return;
        }
        var position = resolveYeongilTrackablePosition(trackable);
        if (!position) {
            return;
        }
        var range = trackable.objectType === "drone" ? 3600.0 : 2600.0;
        var pitch = trackable.objectType === "drone" ? -22.0 : -45.0;
        viewer.camera.flyToBoundingSphere(
            new Cesium.BoundingSphere(position, 950.0),
            {
                duration: 1.0,
                offset: new Cesium.HeadingPitchRange(0.0, Cesium.Math.toRadians(pitch), range)
            }
        );
    }

    function closeYeongilTrackableDetailPopup(trackableId) {
        if (trackableId && yeongilTrackablePopupRefreshId === trackableId) {
            stopYeongilTrackablePopupRefresh();
        }
        if (trackableId) {
            var target = document.getElementById(buildYeongilTrackableModalId(trackableId));
            if (target) {
                target.classList.remove("open");
            }
            return;
        }
        stopYeongilTrackablePopupRefresh();
        var modals = document.querySelectorAll(".yeongil-trackable-detail-floating.open");
        for (var i = 0; i < modals.length; i++) {
            modals[i].classList.remove("open");
        }
    }

    function buildYeongilTrackableModalId(trackableId) {
        return "yeongilTrackableDetail-" + String(trackableId || "unknown").replace(/[^a-zA-Z0-9_-]/g, "_");
    }

    function bringYeongilTrackableModalToFront(backdrop) {
        if (backdrop) {
            backdrop.style.zIndex = String(nextYeongilTrackablePopupZIndex());
        }
    }

    function placeYeongilTrackableModalPanel(backdrop) {
        if (!backdrop) {
            return;
        }
        var panel = backdrop.querySelector(".ais-modal");
        if (!panel) {
            return;
        }
        var left = Math.max(14, Math.round((window.innerWidth - 420) / 2) + 40);
        panel.style.position = "fixed";
        panel.style.left = left + "px";
        panel.style.top = "108px";
        panel.style.margin = "0";
        backdrop.style.alignItems = "stretch";
        backdrop.style.justifyContent = "stretch";
    }

    function enableYeongilTrackableModalDrag(modalId) {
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
            bringYeongilTrackableModalToFront(backdrop);
        });
        header.addEventListener("mousedown", function (event) {
            bringYeongilTrackableModalToFront(backdrop);
            startYeongilTrackableModalDrag(event, panel, backdrop);
        });
    }

    function startYeongilTrackableModalDrag(event, panel, backdrop) {
        if (event.button !== 0 || isYeongilTrackableDragIgnoredTarget(event.target)) {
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
            moveYeongilTrackableModalPanel(panel, moveEvent.clientX - offsetX, moveEvent.clientY - offsetY);
        }

        function onMouseUp() {
            panel.classList.remove("dragging");
            document.removeEventListener("mousemove", onMouseMove);
            document.removeEventListener("mouseup", onMouseUp);
        }

        document.addEventListener("mousemove", onMouseMove);
        document.addEventListener("mouseup", onMouseUp);
    }

    function moveYeongilTrackableModalPanel(panel, left, top) {
        var margin = 8;
        var rect = panel.getBoundingClientRect();
        var maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
        var maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
        panel.style.left = Math.min(Math.max(margin, left), maxLeft) + "px";
        panel.style.top = Math.min(Math.max(margin, top), maxTop) + "px";
    }

    function isYeongilTrackableDragIgnoredTarget(target) {
        return !!(target && target.closest && target.closest("button, input, select, textarea, a"));
    }

    function yeongilTrackableEscapeHtml(value) {
        return String(value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function installYeongilTrackablePopupBootstrap() {
        if (!window.vw) {
            return;
        }
        var previousCallback = window.vw.ws3dInitCallBack;
        window.vw.ws3dInitCallBack = function () {
            if (typeof previousCallback === "function") {
                previousCallback.apply(this, arguments);
            }
            window.setTimeout(function () {
                ensureYeongilTrackablePickHandler();
            }, 1200);
        };
    }

    installYeongilTrackablePopupBootstrap();

/**************************************************************************
 * YEONGIL TRACKABLE POPUP END
 **************************************************************************/
