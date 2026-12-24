// ชื่อเครื่องอ่านง่ายจาก User-Agent + ข้อมูลที่เบราว์เซอร์ส่งมา (รุ่น Android ได้จาก client hints ; iPhone ไม่บอกรุ่น)
module.exports = function deviceLabel(ua, dev) {
  ua = String(ua || ''); dev = dev || {};
  const clean = (v) => String(v || '').replace(/[^\w .+\-()/]/g, '').trim().slice(0, 40);
  let m, os = 'ไม่ทราบเครื่อง';
  if ((m = /(iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/.exec(ua))) os = m[1] + ' iOS ' + m[2] + '.' + m[3];
  else if ((m = /Android (\d+)/.exec(ua))) {
    const old = /Android [\d.]+; (?:[a-z]{2}-[a-z]{2}; )?([^;)]+?)(?: Build|\)|;)/i.exec(ua);
    const model = clean(dev.model) || (old && !/^(K|wv)$/.test(old[1]) ? clean(old[1]) : '');
    os = 'Android ' + (parseInt(dev.os, 10) || m[1]) + (model ? ' ' + model : '');
  } else if (/Windows/.test(ua)) os = 'คอม Windows';
  else if (/Macintosh/.test(ua)) os = 'Mac / iPad';
  const via = dev.app ? 'ติดตั้งเป็นแอป' : / Line\//i.test(ua) ? 'ในแอป LINE' : /FBAN|FBAV/.test(ua) ? 'ในแอป Facebook' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Edg(A|iOS)?\//.test(ua) ? 'Edge' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'เบราว์เซอร์อื่น';
  const mem = Number(dev.mem) > 0 ? ' • RAM ' + (Number(dev.mem) >= 8 ? '8GB ขึ้นไป' : '~' + Number(dev.mem) + 'GB') : '';
  return os + ' • ' + via + mem;
};
