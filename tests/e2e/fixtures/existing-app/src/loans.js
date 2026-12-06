'use strict';

const LOAN_DAYS = 14;

function dueDate(borrowedAt) {
  const d = new Date(borrowedAt);
  d.setUTCDate(d.getUTCDate() + LOAN_DAYS);
  return d;
}

module.exports = { LOAN_DAYS, dueDate };
