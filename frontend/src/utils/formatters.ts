export const formatCurrency = (value: number | string | undefined) => {
  return Number(value || 0).toFixed(2) + " €";
};

export const formatDate = (dateString: string | undefined) => {
  return new Date(dateString ?? '').toLocaleDateString("fr-FR");
};

export const formatAsPhoneNumber = (text: string) => {
  text = text.replaceAll(' ', '')
  if (text.length < 4) return text
  let output = ""
  if (text[0] === "+") {
    output = "+" + text[1] + text[2] + ' ' + text[3] + ' '
    text = text.substring(4)
  }
  output += text.replace(/.{2}/g, '$& ')
  output = output.trim()
  return output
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
