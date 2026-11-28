const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const world = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'mall', 'mall-world.js'), 'utf8');
const html = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
const teleportUi = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'mall', 'mall-ui.js'), 'utf8');

assert.match(html, /mall-world\.js\?v=20261127-teleport-store-image-radius-v1/);
assert.match(world, /STORE_NEAR_IMAGE_EXPANSION_DISTANCE\s*=\s*22\.4\s*;/);
assert.match(world, /STORE_NEAR_IMAGE_EXPANSION_RELEASE_DISTANCE\s*=\s*22\.8\s*;/);
assert.match(teleportUi, /return cameraDistance <= 22 && lookDistance <= 18;/);
assert.match(world, /window\.mallPerformanceProfile\?\.isLowEndMobile\s*&&\s*isWalking/);
assert.match(world, /distanceByStoreCode\.get\(storeCode\)/);
assert.match(world, /distance < nearestStoreDistance/);
assert.match(world, /storeCode === nextExpandedStoreCode/);
assert.match(world, /if \(shop\.userData\.nearbyProductImagesExpanded === shouldExpand\) return/);
assert.match(world, /imageLimit = isLowEndMobile && !isNearbyExpanded\s*\?\s*4\s*:/);
assert.match(world, /\?\s*2\s*:\s*4\s*;/);
assert.match(world, /sh\.userData\.facadeVisualExpandedImageState === expandedImageState/);
assert.match(world, /ensureFacadeStoreVisuals\?\.\(\)/);

const expansionStart = world.indexOf('const STORE_NEAR_IMAGE_EXPANSION_DISTANCE');
const expansionEnd = world.indexOf('const boutiqueStreamProbe', expansionStart);
assert.ok(expansionStart >= 0 && expansionEnd > expansionStart);

function makeShop(code, distance) {
    return {
        userData: {
            isBoutique: true,
            plateCode: code,
            mockDistance: distance,
            nearbyProductImagesExpanded: false,
            storeVisualPayload: {},
            facadeVisualRevision: 1,
            ensureFacadeStoreVisuals() {}
        }
    };
}

const firstStore = makeShop('S-107', 22);
const secondStore = makeShop('S-108', 22.2);
const sandbox = {
    window: { mallPerformanceProfile: { isLowEndMobile: true } },
    isWalking: true,
    allStoreGroups: [firstStore, secondStore],
    camera: { position: {} },
    getDistanceToBoutiqueVolume: shop => shop.userData.mockDistance,
    getDistanceToBoutiqueFront: () => Infinity
};
vm.runInNewContext(
    `${world.slice(expansionStart, expansionEnd)}\nwindow.syncNearbyStoreProductImageExpansion = syncNearbyStoreProductImageExpansion;`,
    sandbox
);

const syncExpansion = sandbox.window.syncNearbyStoreProductImageExpansion;
const assertOnlyExpandedStore = expectedCode => {
    const expanded = sandbox.allStoreGroups
        .filter(shop => shop.userData.nearbyProductImagesExpanded)
        .map(shop => shop.userData.plateCode);
    assert.deepEqual(expanded, expectedCode ? [expectedCode] : []);
};

syncExpansion(200);
assertOnlyExpandedStore('S-107');

firstStore.userData.mockDistance = 22.7;
secondStore.userData.mockDistance = 22.6;
syncExpansion(400);
assertOnlyExpandedStore('S-107');

firstStore.userData.mockDistance = 22.81;
secondStore.userData.mockDistance = 22.9;
syncExpansion(600);
assertOnlyExpandedStore('');

firstStore.userData.mockDistance = 22.3;
secondStore.userData.mockDistance = 22.2;
syncExpansion(800);
assertOnlyExpandedStore('S-108');

console.log('Saved teleport arrivals load one nearest store within 22.4 m; release hysteresis is 22.8 m.');
