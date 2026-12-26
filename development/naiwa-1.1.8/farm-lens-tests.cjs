'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { FarmLens } = require('./FarmLens.ts');

test('each diamond has a stable save slot and excludes the paths between plots', () => {
    const lens = new FarmLens();
    const centers = [[0,64], [-62,26], [62,26], [-124,-12], [0,-12], [124,-12], [-62,-50], [62,-50], [0,-88]];
    centers.forEach(([x, y], slot) => assert.equal(lens.at({ x, y }), slot));
    assert.equal(lens.at({ x: 29, y: 81.25 }), 0); // Exactly on the upper right edge.
    for (const [x, y] of [[29,82], [31,45], [-31,45], [0,26], [0,-50]]) {
        assert.equal(lens.at({ x, y }), null);
    }
});

test('dragging past seven units disqualifies a tap even after returning to its start', () => {
    const lens = new FarmLens(), start = { x: 0, y: 64 };
    lens.start(start);
    lens.move({ x: 7, y: 64 });
    assert.deepEqual([lens.moved, lens.x, lens.y], [false, 0, 0]);
    lens.move({ x: 5, y: 69 });
    assert.deepEqual([lens.moved, lens.x, lens.y], [true, 5, 5]);
    lens.move(start);
    assert.deepEqual([lens.moved, lens.x, lens.y], [true, 0, 0]);
    lens.clear();
    lens.move({ x: 20, y: 90 });
    assert.deepEqual([lens.moved, lens.x, lens.y], [false, 0, 0]);
});

test('plots and buildings follow the same pan and zoom, with empty space between buildings', () => {
    const lens = new FarmLens();
    assert.equal(lens.at({ x: -107, y: 165 }), 'stock');
    assert.equal(lens.at({ x: 118, y: 165 }), 'shop');
    assert.equal(lens.at({ x: 0, y: 165 }), null);
    lens.start({ x: -100, y: 85 });
    lens.move({ x: -40, y: 85 });
    lens.clear();
    assert.equal(lens.at({ x: 0, y: 64 }), null);
    assert.equal(lens.at({ x: 60, y: 64 }), 0);
    assert.equal(lens.at({ x: 60, y: 107 }), 'host'); // Gardener occupies the footpath above the plot.
    assert.equal(lens.at({ x: 60, y: 100 }), null);
    lens.toggle();
    assert.equal(lens.at({ x: 60, y: 107 }), 0);
    assert.equal(lens.at({ x: 60, y: 198 }), null);
    assert.equal(lens.at({ x: 10, y: 198 }), 'stock');
    assert.equal(lens.at({ x: 130, y: 198 }), 'shop');
});

test('pan limits track zoom, and reset cancels a drag in progress', () => {
    const lens = new FarmLens();
    lens.toggle();
    lens.start({ x: 0, y: 0 });
    lens.move({ x: -300, y: 300 });
    assert.deepEqual([lens.x, lens.y, lens.zoom], [-117, 252, 1.2]);
    lens.clear();
    lens.toggle();
    assert.deepEqual([lens.x, lens.y, lens.zoom], [-70, 210, 1]);
    lens.start({ x: 0, y: 0 });
    lens.move({ x: 15, y: -10 });
    assert.deepEqual([lens.x, lens.y], [-55, 200]);
    lens.reset();
    lens.move({ x: 300, y: -300 });
    assert.deepEqual([lens.x, lens.y, lens.zoom, lens.moved], [0, 0, 1, false]);
});

test('dragging down leaves the bottom field and marker above the camera controls',()=>{
    const lens=new FarmLens();
    for(const x of [-320,320]){
        for(let i=0;i<2;i++){
            lens.start({x:0,y:0});lens.move({x,y:-320});lens.clear();
            const y=lens.y-88*lens.zoom;
            assert.equal(lens.at({x:lens.x,y}),8);
            assert(y-21*lens.zoom > -134);
            lens.toggle();
        }
    }
});

test('the basket and the picnic patch move with the world, away from the last plot',()=>{
 const l=new FarmLens();
 assert.equal(l.at({x:-44,y:119}),'picnic');
 assert.equal(l.at({x:0,y:-157}),null); // Fixed button belongs to the HUD.
 assert.equal(l.at({x:0,y:-88}),8);
 l.start({x:0,y:-145});l.move({x:-37,y:64});l.clear();
 assert.equal(l.at({x:-37,y:9}),null);
 l.hasTable=true;
 assert.equal(l.at({x:-37,y:9}),'picnic');
 assert.equal(l.at({x:-37,y:121}),8);
});
