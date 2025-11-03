// Copyright 2018 Google LLC
//
// Sous licence Apache 2.0. Voir le fichier LICENSE pour plus de détails.

const cardValidator = require('simple-card-validator');
const { v4: uuidv4 } = require('uuid');
const pino = require('pino');

const logger = pino({
  name: 'paymentservice-charge',
  messageKey: 'message',
  formatters: {
    level (logLevelString, logLevelNum) {
      return { severity: logLevelString }
    }
  }
});



/**
 * Erreur de base pour les problèmes de carte de crédit.
 */
class CreditCardError extends Error {
  constructor (message) {
    super(message);
    this.code = 400; // Erreur d'argument invalide
  }
}


/**
 * Erreur levée si la carte de crédit est invalide.
 */
class InvalidCreditCard extends CreditCardError {
  constructor (cardType) {
    super(`Les informations de la carte de crédit sont invalides`);
  }
}


/**
 * Erreur levée si la carte n'est pas VISA ou MasterCard.
 */
class UnacceptedCreditCard extends CreditCardError {
  constructor (cardType) {
    super(`Désolé, nous n'acceptons que les cartes VISA ou MasterCard. (${cardType} refusée)`);
  }
}


/**
 * Erreur levée si la carte de crédit est expirée.
 */
class ExpiredCreditCard extends CreditCardError {
  constructor (number, month, year) {
    super(`Votre carte de crédit (finissant par ${number.substr(-4)}) a expiré le ${month}/${year}`);
  }
}

/**
 * Vérifie le numéro de carte de crédit et (simule) le débit de la carte.
 *
 * @param {*} request Objet contenant le montant et les informations de carte de crédit
 * @returns {{transaction_id: string}} Un identifiant de transaction unique (uuid)
 */
module.exports = function charge (request) {
  const { amount, credit_card: creditCard } = request;
  const cardNumber = creditCard.credit_card_number;
  const cardInfo = cardValidator(cardNumber);
  const {
    card_type: cardType,
    valid
  } = cardInfo.getCardDetails();

  if (!valid) { throw new InvalidCreditCard(); }

  // Seules les cartes VISA et MasterCard sont acceptées, les autres types (AMEX, dinersclub, etc.)
  // lèvent une erreur UnacceptedCreditCard.
  if (!(cardType === 'visa' || cardType === 'mastercard')) { throw new UnacceptedCreditCard(cardType); }

  // Vérifie aussi que la carte n'est pas expirée.
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();
  const { credit_card_expiration_year: year, credit_card_expiration_month: month } = creditCard;
  if ((currentYear * 12 + currentMonth) > (year * 12 + month)) { throw new ExpiredCreditCard(cardNumber.replace('-', ''), month, year); }

  logger.info(`Transaction traitée : ${cardType} finissant par ${cardNumber.substr(-4)} \
    Montant : ${amount.currency_code}${amount.units}.${amount.nanos}`);

  return { transaction_id: uuidv4() };
};
