const http = require('http');
const soap = require('soap');

const CBR_WSDL = 'https://www.cbr.ru/DailyInfoWebServ/DailyInfo.asmx?WSDL';
let cbrClientPromise = null;
function getCbrClient() {
  if (!cbrClientPromise) {
    cbrClientPromise = soap.createClientAsync(CBR_WSDL).catch((err) => {
      cbrClientPromise = null;
      throw err;
    });
  }
  return cbrClientPromise;
}

function parseCurs(response) {
  const list =
    response?.GetCursOnDateXMLResult?.ValuteData?.ValuteCursOnDate ?? [];
  const arr = Array.isArray(list) ? list : [list];

  return arr.map((it) => {
    const nom = parseInt(it.Vnom ?? '1', 10) || 1;
    const curs = parseFloat(it.Vcurs ?? '0');
    return {
      vchCode: it.VchCode,
      numCode: it.Vcode,
      name: it.Vname,
      value: curs / nom
    };
  }).filter((x) => x.vchCode && x.name);
}

function parseEnum(response) {
  const list =
    response?.EnumValutesXMLResult?.ValuteData?.EnumValutes ?? [];
  const arr = Array.isArray(list) ? list : [list];

  const map = new Map();
  for (const it of arr) {
    if (it.VcharCode) {
      map.set(it.VcharCode, {
        vcode: it.Vcode,
        vname: it.Vname
      });
    }
  }
  return map;
}

function formatDate(raw) {
  if (raw == null) return null;

  if (typeof raw === 'object' && raw.$value !== undefined) {
    raw = raw.$value;
  }

  if (raw instanceof Date) {
    const d = String(raw.getDate()).padStart(2, '0');
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const y = raw.getFullYear();
    return `${d}.${m}.${y}`;
  }

  const s = String(raw);

  if (/^\d{8}$/.test(s)) {
    return `${s.slice(6, 8)}.${s.slice(4, 6)}.${s.slice(0, 4)}`;
  }

  if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
    const [y, m, d] = s.slice(0, 10).split('-');
    return `${d}.${m}.${y}`;
  }

  if (/^\d{2}\.\d{2}\.\d{4}$/.test(s)) {
    return s;
  }

  return s;
}

const proxyService = {
  ProxyService: {
    ProxyPort: {
      getValutes: async function (args, callback) {
        try {
          const cbrClient = await getCbrClient();
          const today = new Date().toISOString();

          const [
            [cursResponse],
            [enumResponse]
          ] = await Promise.all([
            cbrClient.GetCursOnDateXMLAsync({ On_date: today }),
            cbrClient.EnumValutesXMLAsync({ Seld: false })
          ]);

          const cursList = parseCurs(cursResponse);
          const enumMap = parseEnum(enumResponse);

          const result = cursList.map((item) => {
            const extra = enumMap.get(item.vchCode);
            return {
              code: extra?.vcode ?? item.numCode,
              name: item.name,
              value: item.value
            };
          });

          callback(null, { result: JSON.stringify(result) });
        } catch (err) {
          console.error('Ошибка при запросе к ЦБ:', err);
          callback(err);
        }
      },
    getValute: async function (args, callback) {
  try {
    const cbrClient = await getCbrClient();

    const [dynamicResponse] = await cbrClient.GetCursDynamicXMLAsync({
      FromDate: args.fromDate,
      ToDate: args.toDate,
      ValutaCode: args.valuteCode
    });

    const list = dynamicResponse?.GetCursDynamicXMLResult?.ValuteData?.ValuteCursDynamic ?? [];
    const arr = Array.isArray(list) ? list : [list];

    const result = arr.map((item) => {
  const nom = parseInt(item.Vnom ?? '1', 10) || 1;
  const curs = parseFloat(item.Vcurs ?? '0');
  return {
    date: formatDate(item.CursDate),
    value: curs / nom
  };
}).filter((x) => x.date);

    callback(null, { result: JSON.stringify(result) });
  } catch (err) {
    console.error('Ошибка при запросе динамики курса:', err);
    callback(err);
  }
}
    }
  }
};

const proxyWsdl = require('fs').readFileSync('proxyService.wsdl', 'utf8');

const server = http.createServer((request, response) =>
  response.end('404: Not Found'));

server.listen(8000, () => {
  soap.listen(server, '/proxy', proxyService, proxyWsdl, () => {
    console.log('Прокси запущен: http://localhost:8000/proxy?wsdl');
  });
});