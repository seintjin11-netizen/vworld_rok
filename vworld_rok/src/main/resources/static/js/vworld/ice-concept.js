/**************************************************************************
 * ICE CONCEPT MODULE (standalone)
 *
 * 개념 해빙/빙하 오버레이 — 실측 API 아님, PoC/발표용.
 * 삭제 시: ice-concept.js, arctic_ice_concept.geojson, ice-concept.css,
 *          index.jsp 의 <!-- ICE-CONCEPT START --> ~ <!-- ICE-CONCEPT END --> 블록.
 **************************************************************************/

(function (global) {
    'use strict';

    var config = global.VWORLD_APP_CONFIG || {};
    var ICE_CONCEPT_GEOJSON_URL = config.iceConceptGeoJsonUrl || '/data/ice/arctic_ice_concept.geojson';
    var ICE_CONCEPT_FILL_HEIGHT = 1150;
    var ICE_CONCEPT_DEFAULT_COLOR = '#B8D9EE';
    var ICE_CONCEPT_DEFAULT_ALPHA = 0.30;

    var iceConceptEntities = [];
    var iceConceptGeoJson = null;
    var iceConceptVisible = false;
    var iceConceptModuleReady = false;

    function wrapWs3dInitCallBack() {
        if (!global.vw) {
            return;
        }
        var previous = global.vw.ws3dInitCallBack;
        global.vw.ws3dInitCallBack = function () {
            if (previous) {
                previous();
            }
            initIceConceptModule();
        };
    }

    function initIceConceptModule() {
        iceConceptModuleReady = true;
        updateIceConceptUi();
    }

    function readIceConceptColor() {
        var fallback = ICE_CONCEPT_DEFAULT_COLOR;
        if (typeof readCssColor === 'function') {
            return parseCesiumColor(readCssColor('iceConceptColor', fallback), fallback);
        }
        return parseCesiumColor(fallback, fallback);
    }

    function readIceConceptAlpha() {
        if (typeof readClampedNumber === 'function') {
            return readClampedNumber('iceConceptAlpha', ICE_CONCEPT_DEFAULT_ALPHA, 0.05, 0.75);
        }
        return ICE_CONCEPT_DEFAULT_ALPHA;
    }

    function ensureIceConceptData(done) {
        if (iceConceptGeoJson) {
            done();
            return;
        }
        var join = ICE_CONCEPT_GEOJSON_URL.indexOf('?') >= 0 ? '&' : '?';
        var url = ICE_CONCEPT_GEOJSON_URL + join + '_cb=' + Date.now();
        fetch(url, { cache: 'no-store' })
            .then(function (res) {
                if (!res.ok) {
                    throw new Error('HTTP ' + res.status);
                }
                return res.json();
            })
            .then(function (json) {
                iceConceptGeoJson = json;
                done();
            })
            .catch(function (e) {
                console.error('ice concept geojson load failed', e);
                alert('개념 해빙 GeoJSON 로드 실패: ' + ICE_CONCEPT_GEOJSON_URL);
                updateIceConceptUi();
            });
    }

    function clearIceConceptEntities() {
        if (!viewer || !viewer.entities) {
            iceConceptEntities = [];
            return;
        }
        for (var i = 0; i < iceConceptEntities.length; i++) {
            try {
                viewer.entities.remove(iceConceptEntities[i]);
            } catch (e) {
                console.warn(e);
            }
        }
        iceConceptEntities = [];
    }

    function ringToCartesianPositions(ring) {
        var positions = [];
        if (!ring || !ring.length) {
            return positions;
        }
        for (var i = 0; i < ring.length; i++) {
            var lon = Number(ring[i][0]);
            var lat = Number(ring[i][1]);
            if (isNaN(lon) || isNaN(lat)) {
                continue;
            }
            positions.push(Cesium.Cartesian3.fromDegrees(lon, lat, ICE_CONCEPT_FILL_HEIGHT));
        }
        return positions;
    }

    function addIceConceptPolygonRing(ring, props, color, alpha) {
        if (!viewer || !viewer.entities) {
            return;
        }
        var positions = ringToCartesianPositions(ring);
        if (positions.length < 3) {
            return;
        }
        var name = (props && props.name) ? props.name : 'concept ice';
        var entity = viewer.entities.add({
            name: name + ' (concept ice)',
            polygon: {
                hierarchy: new Cesium.PolygonHierarchy(positions),
                material: color.withAlpha(alpha),
                outline: false,
                perPositionHeight: true,
                arcType: Cesium.ArcType ? Cesium.ArcType.GEODESIC : undefined
            }
        });
        iceConceptEntities.push(entity);
    }

    function addIceConceptFeature(feature) {
        if (!feature || !feature.geometry) {
            return;
        }
        var geom = feature.geometry;
        var props = feature.properties || {};
        var color = readIceConceptColor();
        var alpha = readIceConceptAlpha();

        if (geom.type === 'Polygon') {
            addIceConceptPolygonRing(geom.coordinates[0], props, color, alpha);
            return;
        }
        if (geom.type === 'MultiPolygon') {
            for (var i = 0; i < geom.coordinates.length; i++) {
                var poly = geom.coordinates[i];
                if (poly && poly.length) {
                    addIceConceptPolygonRing(poly[0], props, color, alpha);
                }
            }
        }
    }

    function rebuildIceConceptDisplay() {
        clearIceConceptEntities();
        if (!viewer || !viewer.entities || !iceConceptGeoJson) {
            return;
        }
        var features = iceConceptGeoJson.features || [];
        for (var i = 0; i < features.length; i++) {
            addIceConceptFeature(features[i]);
        }
    }

    function applyIceConcept() {
        if (!viewer || !viewer.entities) {
            alert('viewer 초기화 대기 중');
            return;
        }
        ensureIceConceptData(function () {
            rebuildIceConceptDisplay();
            iceConceptVisible = iceConceptEntities.length > 0;
            updateIceConceptUi();
            if (typeof requestSceneRender === 'function') {
                requestSceneRender();
            }
        });
    }

    function removeIceConcept() {
        clearIceConceptEntities();
        iceConceptVisible = false;
        updateIceConceptUi();
        if (typeof requestSceneRender === 'function') {
            requestSceneRender();
        }
    }

    function redrawIceConceptFromInputs() {
        if (!iceConceptVisible) {
            updateIceConceptUi();
            return;
        }
        applyIceConcept();
    }

    function moveToIceConcept() {
        if (!viewer || !viewer.camera) {
            return;
        }
        if (!iceConceptVisible) {
            applyIceConcept();
        }
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(0.0, 82.0, 4200000.0),
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(-88),
                roll: 0
            },
            duration: 1.6
        });
    }

    function updateIceConceptUi() {
        if (typeof setButtonActive === 'function') {
            setButtonActive('iceConceptOnPanelButton', iceConceptVisible);
            setButtonActive('iceConceptOffPanelButton', !iceConceptVisible);
        }
        if (typeof setElementDisabled === 'function') {
            setElementDisabled('moveIceConceptPanelButton', !iceConceptVisible);
        }
        if (typeof setControlGroupDisabled === 'function') {
            setControlGroupDisabled('iceConceptControls', !iceConceptVisible);
        }
        var controls = document.getElementById('iceConceptControls');
        if (controls) {
            if (iceConceptVisible) {
                controls.classList.add('active');
            } else {
                controls.classList.remove('active');
            }
        }
    }

    global.applyIceConcept = applyIceConcept;
    global.removeIceConcept = removeIceConcept;
    global.redrawIceConceptFromInputs = redrawIceConceptFromInputs;
    global.moveToIceConcept = moveToIceConcept;
    global.updateIceConceptUi = updateIceConceptUi;

    wrapWs3dInitCallBack();
})(typeof window !== 'undefined' ? window : this);
