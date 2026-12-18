// Paste this file into the spreadsheet's bound Apps Script project.
// Use the ID after /folders/ in the Google Drive URL of your geojson folder.
const PUR_FOLDER_ID = 'PASTE_DRIVE_FOLDER_ID_HERE';

function fillPurLocations() {
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getSheetId() !== 352585976 ||
      sheet.getRange('C1:F1').getDisplayValues()[0].join('|') !==
        'จังหวัด|อำเภอ/เขต|ตำบล/แขวง|PUR Link') {
    throw new Error('Select rows on the [WIP] 50% tab with the original C:F headers.');
  }
  const selection = sheet.getActiveRange();
  const first = Math.max(2, selection.getRow());
  const last = Math.min(sheet.getLastRow(), selection.getLastRow());
  if (last < first) return;

  const urls = sheet.getRange(first, 6, last - first + 1, 1).getValues().flat();
  const points = urls.map(purPoint_);
  const hits = points.map(() => new Map());
  const folder = DriveApp.getFolderById(PUR_FOLDER_ID);
  for (const [name, west, south, east, north] of PUR_BOUNDS) {
    const candidates = [];
    points.forEach((point, i) => {
      if (point && point[0] >= west && point[0] <= east &&
          point[1] >= south && point[1] <= north) candidates.push(i);
    });
    if (!candidates.length) continue;
    const files = folder.getFilesByName(name);
    if (!files.hasNext()) throw new Error('Missing boundary file: ' + name);
    const file = files.next();
    if (files.hasNext()) throw new Error('Duplicate boundary filename: ' + name);
    const data = JSON.parse(file.getBlob().getDataAsString('UTF-8').replace(/^\uFEFF/, ''));
    for (const feature of data.features) {
      const p = feature.properties;
      for (const i of candidates) {
        if (purContains_(points[i], feature.geometry)) {
          const names = [p.ADM1_TH, p.ADM2_TH, p.ADM3_TH || ''];
          hits[i].set(p.ADM3_PCODE || p.ADM2_PCODE, names);
        }
      }
    }
  }

  const lock = LockService.getDocumentLock();
  lock.waitLock(10000);
  let filled = 0;
  const review = [];
  try {
    const range = sheet.getRange(first, 3, urls.length, 4);
    const current = range.getValues();
    const formulas = range.getFormulas();
    for (let i = 0; i < urls.length; i++) {
      if (!urls[i]) continue;
      const row = first + i;
      const flag = reason => review.push('Row ' + row + ': ' + reason);
      if (current[i][3] !== urls[i]) { flag('PUR link changed'); continue; }
      if (!points[i]) { flag('invalid coordinates'); continue; }
      if (hits[i].size !== 1) {
        flag(hits[i].size ? 'multiple polygons' : 'no matching polygon');
        continue;
      }
      const names = hits[i].values().next().value;
      if (names.some((name, j) => current[i][j] !== '' && current[i][j] !== name)) {
        flag('existing values differ from ' + names.join(' / '));
        continue;
      }
      if (!names[2]) flag('subdistrict unavailable');
      for (let j = 0; j < 3; j++) {
        if (names[j] && current[i][j] === '' && !formulas[i][j]) {
          sheet.getRange(row, 3 + j).setValue(names[j]);
          filled++;
        }
      }
    }
    SpreadsheetApp.flush();
  } finally {
    lock.releaseLock();
  }
  if (review.length) console.log(review.join('\n'));
  SpreadsheetApp.getUi().alert('Filled ' + filled + ' cells. Review: ' + review.length +
    ' rows.' + (review.length ? '\n' + review.slice(0, 10).join('\n') : '') +
    (review.length > 10 ? '\nSee the execution log for the full list.' : ''));
}

function purPoint_(url) {
  const query = String(url).split('#')[0];
  const lat = /[?&]lat=(-?\d+(?:\.\d+)?)(?:&|$)/i.exec(query);
  const lon = /[?&]lon=(-?\d+(?:\.\d+)?)(?:&|$)/i.exec(query);
  if (!lat || !lon || Math.abs(Number(lat[1])) > 90 || Math.abs(Number(lon[1])) > 180) return null;
  return [Number(lon[1]), Number(lat[1])];
}

// Return 0 outside, 1 inside, and 2 on a ring edge.
function purRing_([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    if ((bx - ax) * (y - ay) === (by - ay) * (x - ax) &&
        x >= Math.min(ax, bx) && x <= Math.max(ax, bx) &&
        y >= Math.min(ay, by) && y <= Math.max(ay, by)) return 2;
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside ? 1 : 0;
}

function purContains_(point, geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.some(([outer, ...holes]) => {
    const exterior = purRing_(point, outer);
    return exterior === 2 || (exterior === 1 && !holes.some(hole => purRing_(point, hole) === 1));
  });
}

// File extents derived from the primary province GeoJSONs, rounded outwards.
// Each row is [filename, west, south, east, north].
const PUR_BOUNDS = [
  ["10-bangkok.geojson", 100.32, 13.49, 100.94, 13.96],
  ["11-SPK.geojson", 100.44, 13.47, 100.97, 13.72],
  ["12-NTB.geojson", 100.26, 13.78, 100.57, 14.15],
  ["13-PTM.geojson", 100.33, 13.91, 100.96, 14.28],
  ["14-PSA.geojson", 100.21, 14.11, 100.83, 14.68],
  ["15-ANG.geojson", 100.19, 14.43, 100.51, 14.81],
  ["16-LBR.geojson", 100.41, 14.64, 101.41, 15.76],
  ["17-SBR.geojson", 100.18, 14.72, 100.49, 15.13],
  ["18-CNT.geojson", 99.71, 14.9, 100.36, 15.42],
  ["19-SRB.geojson", 100.57, 14.24, 101.46, 15.08],
  ["20-CBR.geojson", 100.64, 12.5, 101.72, 13.59],
  ["21-RYN.geojson", 100.98, 12.51, 101.84, 13.17],
  ["22-CBR.geojson", 101.68, 12.28, 102.54, 13.34],
  ["23-TRT.geojson", 102.24, 11.56, 102.92, 12.76],
  ["24-CCS.geojson", 100.84, 13.17, 102, 13.98],
  ["25-PCB.geojson", 101.13, 13.58, 102.13, 14.47],
  ["26-NNY.geojson", 100.91, 13.96, 101.51, 14.52],
  ["27-SKO.geojson", 101.87, 13.23, 102.95, 14.2],
  ["30-NSM.geojson", 101.18, 14.12, 103.02, 15.81],
  ["31-BRR.geojson", 102.43, 14.13, 103.51, 15.8],
  ["32-SRN.geojson", 103.08, 14.32, 104.1, 15.49],
  ["33-SSK.geojson", 103.9, 14.34, 104.91, 15.57],
  ["34-URT1.geojson", 104.37, 14.2, 105.64, 16.1],
  ["34-URT2.geojson", 104.56, 14.42, 105.63, 16.01],
  ["35-YST.geojson", 103.99, 15.28, 104.83, 16.35],
  ["36-CYP.geojson", 101.31, 15.33, 102.46, 16.73],
  ["37-ANC.geojson", 104.41, 15.53, 105.07, 16.29],
  ["38-BUK.geojson", 103.24, 17.77, 104.19, 18.45],
  ["39-NBL.geojson", 101.98, 16.77, 102.68, 17.7],
  ["40-KKN.geojson", 101.74, 15.63, 103.19, 17.09],
  ["41-UDT1.geojson", 102.38, 16.83, 103.16, 17.58],
  ["41-UDT2.geojson", 102.93, 16.8, 103.67, 17.91],
  ["41-UDT3.geojson", 102.01, 17.03, 103.25, 18.09],
  ["42-LOE.geojson", 100.83, 16.75, 102.16, 18.23],
  ["43-NKH.geojson", 102.05, 17.59, 103.42, 18.31],
  ["44-MSK.geojson", 102.84, 15.4, 103.51, 16.65],
  ["45-RET.geojson", 103.26, 15.4, 104.35, 16.48],
  ["46-KLS1.geojson", 103.16, 16.18, 104.25, 16.79],
  ["46-KLS2.geojson", 103.09, 16.18, 104.1, 17.11],
  ["47-SKN.geojson", 103.25, 16.77, 104.44, 18.09],
  ["48-NPN.geojson", 103.98, 16.78, 104.81, 18.03],
  ["49-MDH.geojson", 104.07, 16.18, 104.98, 16.91],
  ["50-CMI.geojson", 98, 17.24, 99.58, 20.15],
  ["51-LPN.geojson", 98.67, 17.42, 99.33, 18.71],
  ["52-LPG.geojson", 98.88, 17.2, 100.13, 19.42],
  ["53-URD.geojson", 99.89, 17.13, 101.2, 18.39],
  ["54-PHE.geojson", 99.36, 17.68, 100.56, 18.84],
  ["55-NAN.geojson", 100.33, 18.01, 101.36, 19.64],
  ["56-PYO.geojson", 99.68, 18.8, 100.63, 19.74],
  ["57-CHR.geojson", 99.25, 18.99, 100.58, 20.47],
  ["58-MHS.geojson", 97.34, 17.63, 98.66, 19.82],
  ["60-NSW.geojson", 99.08, 15.05, 100.84, 16.2],
  ["61-UTN.geojson", 98.98, 14.94, 100.11, 15.8],
  ["62-KPP.geojson", 99.01, 15.85, 100.05, 16.92],
  ["63-TAK.geojson", 97.74, 15.17, 99.47, 17.87],
  ["64-SKT.geojson", 99.31, 16.68, 100.12, 17.83],
  ["65-PNL.geojson", 99.85, 16.31, 101.11, 17.75],
  ["66-PHC.geojson", 99.98, 15.91, 100.8, 16.65],
  ["67-PCB.geojson", 100.63, 15.31, 101.8, 17.18],
  ["70-RBR.geojson", 99.16, 13.14, 100.07, 13.97],
  ["71-KBR.geojson", 98.18, 13.72, 99.88, 15.67],
  ["72-SBR.geojson", 99.27, 14.06, 100.29, 15.09],
  ["73-NPT.geojson", 99.81, 13.64, 100.34, 14.18],
  ["74-SKN.geojson", 100.02, 13.42, 100.43, 13.73],
  ["75-SSK.geojson", 99.85, 13.24, 100.08, 13.52],
  ["76-PBR.geojson", 99.09, 12.56, 100.11, 13.35],
  ["77-PKK.geojson", 99.14, 10.95, 100.04, 12.65],
  ["80-NST.geojson", 99.23, 7.83, 100.34, 9.33],
  ["81-KRB.geojson", 98.61, 7.46, 99.42, 8.69],
  ["82-PNG.geojson", 97.63, 7.74, 98.71, 9.48],
  ["83-PKT.geojson", 98.25, 7.47, 98.49, 8.21],
  ["84-STN.geojson", 98.44, 8.3, 100.1, 10.13],
  ["85-RNG.geojson", 98.32, 9.3, 98.97, 10.79],
  ["86-CMP.geojson", 98.62, 9.6, 99.54, 11.04],
  ["90-SKL.geojson", 100.05, 6.29, 101.11, 7.94],
  ["91-STU.geojson", 99.15, 6.42, 100.23, 7.21],
  ["92-TRN.geojson", 99.05, 6.97, 99.95, 8.02],
  ["93-PTL.geojson", 99.73, 7.09, 100.43, 7.91],
  ["94-PTN.geojson", 101.01, 6.54, 101.73, 6.96],
  ["95-YLA.geojson", 100.83, 5.61, 101.61, 6.69],
  ["96-NTW.geojson", 101.37, 5.73, 102.1, 6.64]
];
