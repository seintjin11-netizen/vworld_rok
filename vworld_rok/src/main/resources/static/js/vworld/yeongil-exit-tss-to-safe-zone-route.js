/**************************************************************************
 * YEONGIL EXIT TSS TO SAFE ZONE ROUTE START
 * - Guide route from Yeongilman exit TSS toward the safe zone.
 * - GeoJSON: static/data/routes/yeongil_exit_tss_to_safe_zone_route.geojson
 **************************************************************************/
    var yeongilExitTssToSafeZoneRouteLayer = createYeongilSimpleRouteLayer({
        urlConfigKey: "yeongilExitTssToSafeZoneRouteUrl",
        fallbackName: "Exit TSS to safe zone",
        defaultColor: "#39d98a",
        defaultAlpha: 0.30,
        defaultLeftNm: 0.08,
        defaultRightNm: 0.08,
        centerlineWidth: 5,
        sampleStepMeters: 80.0,
        smoothingIterations: 0,
        minimumFlyToHeight: 4500.0,
        focus: { lon: 129.45839, lat: 36.13795, height: 6000.0 },
        heights: {
            fill: 25.0,
            boundary: 27.0,
            centerline: 29.0,
            waypoint: 32.0,
            label: 39.0
        },
        onButtonId: "yeongilExitSafeRouteOnButton",
        offButtonId: "yeongilExitSafeRouteOffButton",
        moveButtonId: "yeongilExitSafeRouteMoveButton",
        leftInputId: "yeongilExitSafeCorridorLeftNm",
        rightInputId: "yeongilExitSafeCorridorRightNm",
        colorInputId: "yeongilExitSafeCorridorColor",
        alphaInputId: "yeongilExitSafeCorridorAlpha",
        consoleErrorMessage: "Yeongil exit TSS to safe zone route load failed",
        loadErrorMessage: "Exit TSS to safe zone route GeoJSON load failed: "
    });

    function applyYeongilExitSafeRoute(moveAfterLoad) {
        yeongilExitTssToSafeZoneRouteLayer.apply(moveAfterLoad);
    }

    function removeYeongilExitSafeRoute(requestRender) {
        yeongilExitTssToSafeZoneRouteLayer.remove(requestRender);
    }

    function moveToYeongilExitSafeRoute() {
        yeongilExitTssToSafeZoneRouteLayer.moveTo();
    }

    function redrawYeongilExitSafeRouteSettingsFromInputs() {
        yeongilExitTssToSafeZoneRouteLayer.redraw();
    }

    yeongilExitTssToSafeZoneRouteLayer.updateUi();
/**************************************************************************
 * YEONGIL EXIT TSS TO SAFE ZONE ROUTE END
 **************************************************************************/
