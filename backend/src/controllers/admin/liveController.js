import { ouvrirFlux } from '../../modules/admin/liveEvents.js';

const MESSAGES_LIMITE = {
  en: 'Too many live dashboard connections, try again later',
  fr: 'Trop de connexions au tableau de bord en direct, réessayez plus tard',
  ar: 'عدد كبير جداً من الاتصالات بلوحة التحكم المباشرة، حاول لاحقاً'
};


export const live = async (req, res, next) => {
  try {
    const ouvert = await ouvrirFlux(req, res);
    if (!ouvert) {
      res.status(429).json({
        success: false,
        error: {
          code: 'TOO_MANY_REQUESTS',
          message: MESSAGES_LIMITE[req.locale] || MESSAGES_LIMITE.en,
          details: null
        }
      });
    }
  } catch (err) {
    next(err);
  }
};
