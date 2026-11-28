// services/resend.js
import { Resend } from "resend";

if (!process.env.RESEND_API_KEY) {
  console.warn("RESEND_API_KEY is not set. Email delivery is disabled.");
}

export const resend = {
  emails: {
    send: (...args) => {
      if (!process.env.RESEND_API_KEY) {
        return Promise.resolve({
          data: null,
          error: new Error('Email delivery is disabled because RESEND_API_KEY is not configured')
        });
      }

      return new Resend(process.env.RESEND_API_KEY).emails.send(...args);
    }
  }
};