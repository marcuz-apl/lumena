const ISO3_TO_NUM: Record<string, string> = {
  AFG: '004', ALB: '008', DZA: '012', AGO: '024', ARG: '032', AUS: '036', AUT: '040',
  BGD: '050', BEL: '056', BOL: '068', BRA: '076', BGR: '100', KHM: '116', CMR: '120',
  CAN: '124', CHL: '152', CHN: '156', COL: '170', COD: '180', CRI: '188', HRV: '191',
  CUB: '192', CZE: '203', DNK: '208', DOM: '214', ECU: '218', EGY: '818', ETH: '231',
  FIN: '246', FRA: '250', DEU: '276', GHA: '288', GRC: '300', GTM: '320', HUN: '348',
  ISL: '352', IND: '356', IDN: '360', IRN: '364', IRQ: '368', IRL: '372', ISR: '376',
  ITA: '380', JPN: '392', KAZ: '398', KEN: '404', KOR: '410', PRK: '408', KWT: '414',
  MYS: '458', MEX: '484', MAR: '504', MMR: '104', NPL: '524', NLD: '528', NZL: '554',
  NGA: '566', NOR: '578', PAK: '586', PAN: '591', PER: '604', PHL: '608', POL: '616',
  PRT: '620', QAT: '634', ROU: '642', RUS: '643', SAU: '682', SRB: '688', SGP: '702',
  SVK: '703', ZAF: '710', ESP: '724', LKA: '144', SWE: '752', CHE: '756', TWN: '158',
  TZA: '834', THA: '764', TUN: '788', TUR: '792', UKR: '804', ARE: '784', GBR: '826',
  USA: '840', URY: '858', UZB: '860', VEN: '862', VNM: '704', ZMB: '894', ZWE: '716',
};

const NAME_TO_NUM: Record<string, string> = {
  'united states': '840', 'united states of america': '840', usa: '840',
  'united kingdom': '826', uk: '826', 'great britain': '826',
  norway: '578', iceland: '352', brazil: '076', 'new zealand': '554', canada: '124',
  sweden: '752', denmark: '208', germany: '276', spain: '724', france: '250',
  italy: '380', china: '156', india: '356', japan: '392', 'south korea': '410',
  australia: '036', 'south africa': '710', kenya: '404', mexico: '484', argentina: '032',
  chile: '152', 'saudi arabia': '682', indonesia: '360', vietnam: '704', nigeria: '566',
  egypt: '818', turkey: '792', poland: '616', russia: '643', taiwan: '158',
  netherlands: '528', switzerland: '756', ukraine: '804', colombia: '170', uae: '784',
};

export function resolveCountryNumericId(raw: string | number | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const text = String(raw).trim();
  if (!text) return null;
  if (/^\d{1,3}$/.test(text)) return text.padStart(3, '0');
  const upper = text.toUpperCase();
  if (ISO3_TO_NUM[upper]) return ISO3_TO_NUM[upper];
  const lower = text.toLowerCase();
  if (NAME_TO_NUM[lower]) return NAME_TO_NUM[lower];
  return null;
}
