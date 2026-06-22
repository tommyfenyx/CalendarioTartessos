/**
 * tartessos-calendar.js
 * =====================
 * Library for conversion and representation of the Tartessian Calendar
 * and the Persian Calendar (Solar Hijri / Jalali).
 * Version: 2.0.1
 * License: MIT
 * Copyright (c) 1405 Tommy Fenyx | Kingdom of Tartessos
 * https://github.com/tommyfenyx/CalendarioTartessos
 *
 * Description:
 * The Tartessian Calendar is based on the Persian solar calendar but with
 * 6-day weeks: Amadei, Soldei, Tredei, Vishnudei, Liberdei, Kidei.
 * Month names are Persian adapted to Spanish orthography.
 * Conversion algorithm based on Julian Day Number (JDN),
 * ensuring accurate equinox and leap-year calculations.
 *
 * Usage (browser, Node.js or ES module):
 *   const tc = TartessosCalendar;
 *   tc.gregorianToTartessos(2019, 4, 30); // Refoundation of Tartessos Kingdom
 *   tc.tartessosToGregorian(1398, 2, 10);
 *   tc.today();
 *
 * Changelog 2.0.1:
 *   - today() computes the date from local calendar date components
 *     (year/month/day), NOT from Date.now() via unixToJD. Using a raw
 *     Unix timestamp causes a one-day mismatch between the Tartessian and
 *     Gregorian halves of the result for roughly half of each day (any
 *     time after 12:00 UTC), because unixToJD returns a JD referenced to
 *     UTC noon while the rest of the library expects local calendar dates.
 *   - unixToJD is still exposed as an optional utility for advanced
 *     integrations that explicitly want JD from a Unix timestamp, but it
 *     is intentionally NOT used internally by today().
 *   - gregorianToTartessos/tartessosToGregorian include `jdn` in their
 *     result (needed by the official web app, kept hidden from its UI).
 */
/**
 * tartessos-calendar.js
 * =====================
 * Biblioteca para la conversión y representación del Calendario Tartésico
 * y el Calendario Persa (Solar Hijri / Jalali).
 * Versión: 2.0.1
 * Licencia: MIT
 * Copyright (c) 1405 Tommy Fenyx | Reino de Tartessos
 * https://github.com/tommyfenyx/CalendarioTartessos
 *
 * Descripción:
 * El Calendario Tartésico está basado en el calendario persa solar pero con
 * semanas de 6 días: Amadei, Soldei, Tredei, Vishnudei, Liberdei, Kidei.
 * Los nombres de los meses son los persas adaptados a la grafía castellana.
 * El algoritmo de conversión se basa en el Número de Día Juliano (JDN),
 * garantizando el cálculo correcto de equinoccios y años bisiestos.
 *
 * Uso (navegador, Node.js o ES module):
 *   const tc = TartessosCalendar;
 *   tc.gregorianToTartessos(2019, 4, 30); // Refundación del Reino de Tartessos
 *   tc.tartessosToGregorian(1398, 2, 10);
 *   tc.today();
 *
 * Registro de cambios 2.0.1:
 *   - today() calcula la fecha a partir de los componentes de fecha local
 *     (año/mes/día), NO desde Date.now() vía unixToJD. Usar el timestamp
 *     Unix crudo provoca un desajuste de un día entre las mitades
 *     tartésica y gregoriana del resultado durante aproximadamente media
 *     jornada (cualquier hora después de las 12:00 UTC), porque unixToJD
 *     devuelve un JD referenciado al mediodía UTC mientras el resto de la
 *     librería espera fechas de calendario locales.
 *   - unixToJD se mantiene expuesta como utilidad opcional para
 *     integraciones avanzadas que necesiten JD a partir de un timestamp
 *     Unix explícitamente, pero NO se usa internamente en today().
 *   - gregorianToTartessos/tartessosToGregorian incluyen `jdn` en su
 *     resultado (lo necesita la web app oficial, oculto en su UI).
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();           // CommonJS / Node.js
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);                  // AMD / RequireJS
  } else {
    root.TartessosCalendar = factory();   // Navegador global
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  // ─── Constantes ────────────────────────────────────────────────────────────
  /** Época del calendario persa en JDN (1 Farvardin 1 SH = 19 marzo 622 d.C.) */
  var PERSIAN_EPOCH = 1948320.5;
  /** Época del calendario gregoriano en JDN (1 enero 1 d.C.) */
  var GREGORIAN_EPOCH = 1721425.5;
  /**
   * Ancla del ciclo semanal tartésico.
   * JDN 2458604 = 30 de abril de 2019 (refundación del Reino de Tartessos) = Liberdei (día 4 de la semana).
   * Fórmula: (JDN + 2) mod 6 → índice de día tartésico.
   */
  var TARTESSOS_JDN_ANCHOR = 2458604;
  // ─── Nombres ───────────────────────────────────────────────────────────────
  /**
   * Nombres de los meses del calendario tartésico.
   * Basados en los meses persas con adaptación a la grafía castellana.
   * (Sin normativa oficial aún; se acepta también la grafía persa original.)
   */
  var MONTHS = [
    'Farvardin',   //  1 — 31 días
    'Ordibehesht', //  2 — 31 días
    'Jordad',      //  3 — 31 días  (Khordad → Jordad, [χ] → j castellana)
    'Tir',         //  4 — 31 días
    'Mordad',      //  5 — 31 días
    'Shahrivar',   //  6 — 31 días
    'Mehr',        //  7 — 30 días
    'Aban',        //  8 — 30 días
    'Azar',        //  9 — 30 días
    'Dey',         // 10 — 30 días
    'Bahman',      // 11 — 30 días
    'Esfand'       // 12 — 29 días (30 en año bisiesto)
  ];
  /** Días de cada mes en año común. El mes 12 (Esfand) varía con el bisiesto. */
  var MONTH_LENGTHS = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29];
  /**
   * Días de la semana tartésica (6 días).
   * Índice 0 = Amadei (inicio de semana).
   */
  var WEEKDAYS = ['Amadei', 'Soldei', 'Tredei', 'Vishnudei', 'Liberdei', 'Kidei'];
  /** Nombres de los meses gregorianos en castellano. */
  var GREGORIAN_MONTHS = [
    'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
  ];
  /** Días de la semana gregorianos en castellano (0 = lunes, JDN mod 7). */
  var GREGORIAN_WEEKDAYS = [
    'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'
  ];
  // ─── Utilidades internas ───────────────────────────────────────────────────
  /** Módulo matemático correcto para valores negativos. */
  function mod(a, b) {
    return a - (b * Math.floor(a / b));
  }
  // ─── Año bisiesto ──────────────────────────────────────────────────────────
  /**
   * Determina si un año del calendario tartésico/persa es bisiesto.
   * Usa el ciclo de 2820 años (algoritmo de la era Sassánida).
   * En año bisiesto, Esfand tiene 30 días en lugar de 29.
   *
   * @param {number} year - Año tartésico/persa
   * @returns {boolean}
   */
  function isPersianLeapYear(year) {
    var epbase = year - 474;
    var epyear = 474 + mod(epbase, 2820);
    return mod((epyear * 682) + 110, 2816) < 682;
  }
  /**
   * Determina si un año gregoriano es bisiesto.
   *
   * @param {number} year - Año gregoriano
   * @returns {boolean}
   */
  function isGregorianLeapYear(year) {
    return ((year % 4) === 0) && (!((year % 100 === 0) && (year % 400 !== 0)));
  }
  // ─── Días en el mes ────────────────────────────────────────────────────────
  /**
   * Número de días de un mes del calendario tartésico.
   *
   * @param {number} year  - Año tartésico
   * @param {number} month - Mes (1–12)
   * @returns {number}
   */
  function daysInPersianMonth(year, month) {
    if (month < 1 || month > 12) return 0;
    if (month === 12) return isPersianLeapYear(year) ? 30 : 29;
    return MONTH_LENGTHS[month - 1];
  }
  /**
   * Número de días de un mes gregoriano.
   *
   * @param {number} year  - Año gregoriano
   * @param {number} month - Mes (1–12)
   * @returns {number}
   */
  function daysInGregorianMonth(year, month) {
    var lengths = [31, isGregorianLeapYear(year) ? 29 : 28,
      31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return lengths[month - 1] || 0;
  }
  // ─── Conversiones a JDN ────────────────────────────────────────────────────
  /**
   * Convierte un timestamp Unix (milisegundos) a Número de Día Juliano (JD).
   * Utilidad opcional para integraciones avanzadas. NO se usa internamente
   * en today() — ver Changelog 2.0.1 en la cabecera del archivo.
   *
   * @param {number} unixMs - Milisegundos desde epoch Unix
   * @returns {number} JD (valor decimal)
   */
  function unixToJD(unixMs) {
    return (unixMs / 86400000) + 2440587.5;
  }
  /**
   * Convierte una fecha persa/tartésica a Número de Día Juliano (JDN).
   *
   * @param {number} year  - Año tartésico
   * @param {number} month - Mes (1–12)
   * @param {number} day   - Día
   * @returns {number} JD (valor decimal terminado en .5)
   */
  function persianToJD(year, month, day) {
    var epbase = year - ((year >= 0) ? 474 : 473);
    var epyear = 474 + mod(epbase, 2820);
    return day +
      ((month <= 7) ? ((month - 1) * 31) : (((month - 1) * 30) + 6)) +
      Math.floor(((epyear * 682) - 110) / 2816) +
      ((epyear - 1) * 365) +
      Math.floor(epbase / 2820) * 1029983 +
      (PERSIAN_EPOCH - 1);
  }
  /**
   * Convierte una fecha gregoriana a Número de Día Juliano (JDN).
   *
   * @param {number} year  - Año gregoriano
   * @param {number} month - Mes (1–12)
   * @param {number} day   - Día
   * @returns {number} JD (valor decimal terminado en .5)
   */
  function gregorianToJD(year, month, day) {
    var leapAdj = (month <= 2) ? 0 : (isGregorianLeapYear(year) ? -1 : -2);
    return (GREGORIAN_EPOCH - 1) +
      (365 * (year - 1)) +
      Math.floor((year - 1) / 4) +
      (-Math.floor((year - 1) / 100)) +
      Math.floor((year - 1) / 400) +
      Math.floor((((367 * month) - 362) / 12) + leapAdj + day);
  }
  // ─── Conversiones desde JDN ────────────────────────────────────────────────
  /**
   * Convierte un JDN a fecha persa/tartésica.
   *
   * @param {number} jd - Número de Día Juliano
   * @returns {number[]} [year, month, day]
   */
  function jdToPersian(jd) {
    jd = Math.floor(jd) + 0.5;
    var depoch = jd - persianToJD(475, 1, 1);
    var cycle = Math.floor(depoch / 1029983);
    var cyear = mod(depoch, 1029983);
    var ycycle;
    if (cyear === 1029982) {
      ycycle = 2820;
    } else {
      var aux1 = Math.floor(cyear / 366);
      var aux2 = mod(cyear, 366);
      ycycle = Math.floor(((2134 * aux1) + (2816 * aux2) + 2815) / 1028522) + aux1 + 1;
    }
    var year = ycycle + (2820 * cycle) + 474;
    if (year <= 0) year--;
    var yday = (jd - persianToJD(year, 1, 1)) + 1;
    var month = (yday <= 186) ? Math.ceil(yday / 31) : Math.ceil((yday - 6) / 30);
    var day = Math.round((jd - persianToJD(year, month, 1)) + 1);
    return [year, month, day];
  }
  /**
   * Convierte un JDN a fecha gregoriana.
   *
   * @param {number} jd - Número de Día Juliano
   * @returns {number[]} [year, month, day]
   */
  function jdToGregorian(jd) {
    var wjd = Math.floor(jd - 0.5) + 0.5;
    var depoch = wjd - GREGORIAN_EPOCH;
    var quadricent = Math.floor(depoch / 146097);
    var dqc = mod(depoch, 146097);
    var cent = Math.floor(dqc / 36524);
    var dcent = mod(dqc, 36524);
    var quad = Math.floor(dcent / 1461);
    var dquad = mod(dcent, 1461);
    var yindex = Math.floor(dquad / 365);
    var year = (quadricent * 400) + (cent * 100) + (quad * 4) + yindex;
    if (!((cent === 4) || (yindex === 4))) year++;
    var yearday = wjd - gregorianToJD(year, 1, 1);
    var leapadj = (wjd < gregorianToJD(year, 3, 1)) ? 0 : (isGregorianLeapYear(year) ? 1 : 2);
    var month = Math.floor((((yearday + leapadj) * 12) + 373) / 367);
    var day = Math.round((wjd - gregorianToJD(year, month, 1)) + 1);
    return [year, month, day];
  }
  // ─── Día de la semana ──────────────────────────────────────────────────────
  /**
   * Obtiene el JDN entero (al mediodía) a partir de un JD de medianoche.
   *
   * @param {number} jd
   * @returns {number}
   */
  function jdnFromJD(jd) {
    return Math.floor(jd + 0.5);
  }
  /**
   * Día de la semana gregoriano a partir de un JDN.
   * Basado en que JDN 0 fue lunes.
   *
   * @param {number} jdn - JDN entero
   * @returns {{ index: number, name: string }}
   *   index: 0=lunes … 6=domingo
   */
  function gregorianWeekday(jdn) {
    var idx = jdn % 7;
    return { index: idx, name: GREGORIAN_WEEKDAYS[idx] };
  }
  /**
   * Día de la semana tartésico (6 días) a partir de un JDN.
   * Ancla: JDN 2458604 (30 abril 2019, refundación del Reino de Tartessos) = Liberdei (índice 4).
   *
   * @param {number} jdn - JDN entero
   * @returns {{ index: number, name: string }}
   *   index: 0=Amadei … 5=Kidei
   */
  function tartessosWeekday(jdn) {
    var idx = mod(jdn + 2, 6);
    return { index: idx, name: WEEKDAYS[idx] };
  }
  // ─── Validación ────────────────────────────────────────────────────────────
  /**
   * Valida una fecha tartésica.
   *
   * @param {number} year
   * @param {number} month
   * @param {number} day
   * @returns {boolean}
   */
  function isValidPersianDate(year, month, day) {
    if (!Number.isInteger(month) || month < 1 || month > 12) return false;
    if (!Number.isInteger(day) || day < 1) return false;
    return day <= daysInPersianMonth(year, month);
  }
  /**
   * Valida una fecha gregoriana.
   *
   * @param {number} year
   * @param {number} month
   * @param {number} day
   * @returns {boolean}
   */
  function isValidGregorianDate(year, month, day) {
    if (!Number.isInteger(month) || month < 1 || month > 12) return false;
    if (!Number.isInteger(day) || day < 1) return false;
    return day <= daysInGregorianMonth(year, month);
  }
  // ─── API pública ───────────────────────────────────────────────────────────
  /**
   * Resultado de una conversión de fecha.
   * @typedef {Object} DateResult
   * @property {number} year            - Año
   * @property {number} month           - Mes (1–12)
   * @property {string} monthName       - Nombre del mes
   * @property {number} day             - Día
   * @property {boolean} leapYear       - ¿Año bisiesto?
   * @property {Object} weekday         - Día de la semana tartésico
   * @property {number} weekday.index   - Índice (0=Amadei…5=Kidei)
   * @property {string} weekday.name    - Nombre tartésico
   * @property {Object} gregorianWeekday - Día de la semana gregoriano
   * @property {number} gregorianWeekday.index - Índice (0=lunes…6=domingo)
   * @property {string} gregorianWeekday.name  - Nombre en castellano
   * @property {number} jdn             - Número de Día Juliano (entero)
   */
  /**
   * Convierte una fecha gregoriana al calendario tartésico.
   *
   * @param {number} gYear  - Año gregoriano
   * @param {number} gMonth - Mes gregoriano (1–12)
   * @param {number} gDay   - Día gregoriano
   * @returns {DateResult}
   * @throws {Error} Si la fecha gregoriana no es válida
   *
   * @example
   * // 30 de abril de 2019: refundación del Reino de Tartessos
   * TartessosCalendar.gregorianToTartessos(2019, 4, 30);
   * // → { year:1398, month:2, monthName:'Ordibehesht', day:10,
   * //     leapYear:false,
   * //     weekday:{ index:4, name:'Liberdei' },
   * //     gregorianWeekday:{ index:1, name:'martes' }, jdn:2458604 }
   */
  function gregorianToTartessos(gYear, gMonth, gDay) {
    if (!isValidGregorianDate(gYear, gMonth, gDay)) {
      throw new Error('Fecha gregoriana no válida: ' + gYear + '-' + gMonth + '-' + gDay);
    }
    var jd = gregorianToJD(gYear, gMonth, gDay);
    var jdn = jdnFromJD(jd);
    var parts = jdToPersian(jd);
    var py = parts[0], pm = parts[1], pd = parts[2];
    return {
      year: py,
      month: pm,
      monthName: MONTHS[pm - 1],
      day: pd,
      leapYear: isPersianLeapYear(py),
      weekday: tartessosWeekday(jdn),
      gregorianWeekday: gregorianWeekday(jdn),
      jdn: jdn
    };
  }
  /**
   * Convierte una fecha tartésica/persa al calendario gregoriano.
   *
   * @param {number} tYear  - Año tartésico
   * @param {number} tMonth - Mes tartésico (1–12)
   * @param {number} tDay   - Día tartésico
   * @returns {DateResult}
   * @throws {Error} Si la fecha tartésica no es válida
   *
   * @example
   * // 10 de Ordibehesht de 1398: refundación del Reino de Tartessos
   * TartessosCalendar.tartessosToGregorian(1398, 2, 10);
   * // → { year:2019, month:4, monthName:'abril', day:30,
   * //     leapYear:false,
   * //     weekday:{ index:4, name:'Liberdei' },
   * //     gregorianWeekday:{ index:1, name:'martes' }, jdn:2458604 }
   */
  function tartessosToGregorian(tYear, tMonth, tDay) {
    if (!isValidPersianDate(tYear, tMonth, tDay)) {
      throw new Error('Fecha tartésica no válida: ' + tYear + '-' + tMonth + '-' + tDay);
    }
    var jd = persianToJD(tYear, tMonth, tDay);
    var jdn = jdnFromJD(jd);
    var parts = jdToGregorian(jd);
    var gy = parts[0], gm = parts[1], gd = parts[2];
    return {
      year: gy,
      month: gm,
      monthName: GREGORIAN_MONTHS[gm - 1],
      day: gd,
      leapYear: isGregorianLeapYear(gy),
      weekday: tartessosWeekday(jdn),
      gregorianWeekday: gregorianWeekday(jdn),
      jdn: jdn
    };
  }
  /**
   * Devuelve la fecha tartésica de hoy (usando la fecha local del sistema).
   *
   * IMPORTANTE: se calcula a partir de los componentes de fecha local
   * (getFullYear/getMonth/getDate), NO a partir de Date.now() + unixToJD.
   * Ver Changelog 2.0.1 en la cabecera del archivo para la razón.
   *
   * @returns {{ tartessos: DateResult, gregorian: DateResult }}
   *
   * @example
   * const hoy = TartessosCalendar.today();
   * console.log(hoy.tartessos.weekday.name); // p.ej. 'Liberdei'
   * console.log(hoy.gregorian.day);          // el día gregoriano actual
   */
  function today() {
    var now = new Date();
    var gy = now.getFullYear();
    var gm = now.getMonth() + 1;
    var gd = now.getDate();
    var tResult = gregorianToTartessos(gy, gm, gd);
    var jdn = tResult.jdn;
    return {
      tartessos: tResult,
      gregorian: {
        year: gy,
        month: gm,
        monthName: GREGORIAN_MONTHS[gm - 1],
        day: gd,
        leapYear: isGregorianLeapYear(gy),
        weekday: tartessosWeekday(jdn),
        gregorianWeekday: gregorianWeekday(jdn),
        jdn: jdn
      }
    };
  }
  /**
   * Formatea una fecha tartésica como cadena de texto.
   *
   * @param {number} year
   * @param {number} month
   * @param {number} day
   * @param {boolean} [includeWeekday=true]
   * @returns {string}
   *
   * @example
   * TartessosCalendar.formatTartessos(1398, 2, 10, true);
   * // → 'Liberdei, 10 de Ordibehesht de 1398'
   */
  function formatTartessos(year, month, day, includeWeekday) {
    var jd = persianToJD(year, month, day);
    var jdn = jdnFromJD(jd);
    var wd = tartessosWeekday(jdn);
    var base = day + ' de ' + MONTHS[month - 1] + ' de ' + year;
    return (includeWeekday !== false) ? (wd.name + ', ' + base) : base;
  }
  /**
   * Formatea una fecha gregoriana como cadena de texto.
   *
   * @param {number} year
   * @param {number} month
   * @param {number} day
   * @param {boolean} [includeWeekday=true]
   * @returns {string}
   *
   * @example
   * TartessosCalendar.formatGregorian(2019, 4, 30, true);
   * // → 'martes, 30 de abril de 2019'
   */
  function formatGregorian(year, month, day, includeWeekday) {
    var jd = gregorianToJD(year, month, day);
    var jdn = jdnFromJD(jd);
    var wd = gregorianWeekday(jdn);
    var base = day + ' de ' + GREGORIAN_MONTHS[month - 1] + ' de ' + year;
    return (includeWeekday !== false) ? (wd.name + ', ' + base) : base;
  }
  // ─── Interfaz pública ───────────────────────────────────────────────────────
  return {
    // Conversión principal
    gregorianToTartessos: gregorianToTartessos,
    tartessosToGregorian: tartessosToGregorian,
    today: today,
    // Formato
    formatTartessos: formatTartessos,
    formatGregorian: formatGregorian,
    // Utilidades
    isPersianLeapYear: isPersianLeapYear,
    isGregorianLeapYear: isGregorianLeapYear,
    daysInPersianMonth: daysInPersianMonth,
    daysInGregorianMonth: daysInGregorianMonth,
    isValidPersianDate: isValidPersianDate,
    isValidGregorianDate: isValidGregorianDate,
    // Acceso directo a JDN (para integraciones avanzadas)
    unixToJD: unixToJD,
    persianToJD: persianToJD,
    gregorianToJD: gregorianToJD,
    jdToPersian: jdToPersian,
    jdToGregorian: jdToGregorian,
    tartessosWeekday: tartessosWeekday,
    gregorianWeekday: gregorianWeekday,
    // Constantes
    MONTHS: MONTHS,
    WEEKDAYS: WEEKDAYS,
    GREGORIAN_MONTHS: GREGORIAN_MONTHS,
    GREGORIAN_WEEKDAYS: GREGORIAN_WEEKDAYS,
    MONTH_LENGTHS: MONTH_LENGTHS,
    PERSIAN_EPOCH: PERSIAN_EPOCH
  };
}));
