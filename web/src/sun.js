// Solar position (NOAA simplified) -> direction vector (y up, -z north)
export function sunPosition(date, lat, lon, tzHours) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getFullYear(), 0, 0);
  const utcMs = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), date.getHours(), date.getMinutes()) - tzHours * 3600e3;
  const dayOfYear = Math.floor((utcMs - start) / 864e5);
  const hourUTC = ((utcMs / 3600e3) % 24 + 24) % 24;
  const g = 2 * Math.PI / 365 * (dayOfYear - 1 + (hourUTC - 12) / 24);
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const tst = hourUTC * 60 + eqt + 4 * lon;
  const ha = (tst / 4 - 180) * rad;
  const latR = lat * rad;
  const cosZen = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
  const zen = Math.acos(Math.max(-1, Math.min(1, cosZen)));
  const elev = Math.PI / 2 - zen;
  let az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(latR) - Math.tan(decl) * Math.cos(latR)) + Math.PI; // from north, clockwise
  // world: north = -z, east = +x
  const x = Math.sin(az) * Math.cos(elev), z = -Math.cos(az) * Math.cos(elev), y = Math.sin(elev);
  return { x, y, z, elevation: elev / rad, azimuth: az / rad };
}
