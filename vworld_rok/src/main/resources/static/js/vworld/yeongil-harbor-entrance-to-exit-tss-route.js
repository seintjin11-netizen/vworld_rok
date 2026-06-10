/**************************************************************************
 * YEONGIL HARBOR ENTRANCE TO EXIT TSS ROUTE START
 * - Unloaded vessel guide route from Yeongilman harbor entrance to exit TSS.
 * - GeoJSON: static/data/routes/yeongil_harbor_entrance_to_exit_tss_route.geojson
 **************************************************************************/
    var yeongilHarborEntranceToExitTssRouteLayer = createYeongilSimpleRouteLayer({
        urlConfigKey: "yeongilHarborEntranceToExitTssRouteUrl",
        fallbackName: "Harbor entrance to exit TSS",
        defaultColor: "#f0c33c",
        defaultAlpha: 0.30,
        defaultLeftNm: 0.08,
        defaultRightNm: 0.08,
        centerlineWidth: 5,
        sampleStepMeters: 80.0,
        smoothingIterations: 0,
        minimumFlyToHeight: 4500.0,
        focus: { lon: 129.43586, lat: 36.11828, height: 6000.0 },
        heights: {
            fill: 24.0,
            boundary: 26.0,
            centerline: 28.0,
            waypoint: 31.0,
            label: 38.0
        },
        onButtonId: "yeongilHarborExitRouteOnButton",
        offButtonId: "yeongilHarborExitRouteOffButton",
        moveButtonId: "yeongilHarborExitRouteMoveButton",
        leftInputId: "yeongilHarborExitCorridorLeftNm",
        rightInputId: "yeongilHarborExitCorridorRightNm",
        colorInputId: "yeongilHarborExitCorridorColor",
        alphaInputId: "yeongilHarborExitCorridorAlpha",
        consoleErrorMessage: "Yeongil harbor entrance to exit TSS route load failed",
        loadErrorMessage: "Harbor entrance to exit TSS route GeoJSON load failed: "
    });

    function applyYeongilHarborExitRoute(moveAfterLoad) {
        yeongilHarborEntranceToExitTssRouteLayer.apply(moveAfterLoad);
    }

    function removeYeongilHarborExitRoute(requestRender) {
        yeongilHarborEntranceToExitTssRouteLayer.remove(requestRender);
    }

    function moveToYeongilHarborExitRoute() {
        yeongilHarborEntranceToExitTssRouteLayer.moveTo();
    }

    function redrawYeongilHarborExitRouteSettingsFromInputs() {
        yeongilHarborEntranceToExitTssRouteLayer.redraw();
    }

    yeongilHarborEntranceToExitTssRouteLayer.updateUi();
/**************************************************************************
 * YEONGIL HARBOR ENTRANCE TO EXIT TSS ROUTE END
 **************************************************************************/
