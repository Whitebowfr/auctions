export const formatCurrency = (value: number | string | undefined) => {
  return Number(value || 0).toFixed(2) + " €";
};

export const formatDate = (dateString: string | undefined) => {
  return new Date(dateString ?? '').toLocaleDateString("fr-FR");
};

export const formatAsPhoneNumber = (text: string) => {
  text = text.replaceAll(' ', '')
  if (text.length < 4) return text
  if (text[0] === "+") {
    const digits = text.slice(1).replace(/\D/g, '')
    // French numbers keep the familiar "+33 X XX XX .." grouping
    if (digits.startsWith('33')) return ('+33 ' + digits[2] + ' ' + digits.slice(3).replace(/.{2}/g, '$& ')).trimEnd()
    // Any other country code: pair the digits after the '+' (best effort)
    return ('+' + digits.replace(/.{2}/g, '$& ')).trimEnd()
  }
  return text.replace(/.{2}/g, '$& ').trim()
}

export const validatePhoneNumber = (text: string) => {
  if (text.match(/^(?:(?:\+|00)33|0)\s*[1-9](?:[\s.-]*\d{2}){4}$/gmi)) {
    return ""
  }
  return "Numéro invalide"
}

/** TVA contained in a TTC amount: montant × 0,2/1,2. */
export const tvaFromTtc = (ttc: number) => ttc * (0.2 / 1.2);

/**
 * Bill arithmetic. Lot prices are TTC (their TVA = price × 0,2/1,2). The fee is
 * TTC too: feeRate% of the TTC lot total, with its TVA included in the fee
 * (fee TVA = fee × 0,2/1,2). Total = TTC lot total + TTC fee (+ frais en sus).
 */
export const computeBillTotals = (totalAmount: number, feeRate: number, fraisEnSus = 0) => {
  const frais = totalAmount * feeRate / 100;
  const tvaFrais = tvaFromTtc(frais);
  const tvaFraisEnSus = fraisEnSus * 0.2;
  const sousTotal2 = frais + fraisEnSus + tvaFraisEnSus;
  return {
    frais,
    tvaFrais,
    tvaFraisEnSus,
    sousTotal2,
    total: totalAmount + sousTotal2,
    dontTva: tvaFromTtc(totalAmount)
  };
};
