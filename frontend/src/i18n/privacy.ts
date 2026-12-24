import type { Lang } from "../contexts/LanguageContext";

interface PrivacyText {
  intro: string;
  sections: { title: string; points: string[] }[];
}

// Describes what the code does. Change it together with the code: page_view.py,
// purge.py, public_data.py, scheduler.py and the backup bucket's 30 days.
export const PRIVACY: Record<Lang, PrivacyText> = {
  en: {
    intro: "What Marketplace.aw knows about you, who sees it, and how to remove it.",
    sections: [
      {
        title: "What we store",
        points: [
          "Your email address, which you use to log in, and the country you signed up from.",
          "What you add to your profile: name, photo, area, languages, phone and WhatsApp number.",
          "Your ads and photos, favourites, alerts, ratings and the messages you send. We remove location data from photos.",
          "What you send us through the contact form or when you report an ad.",
        ],
      },
      {
        title: "Who sees it",
        points: [
          "Everyone sees your name, photo, area, languages, ratings and ads.",
          "Your phone and WhatsApp number are only shown if you tick “Public” in your settings.",
          "Your email address is not shown to other users.",
          "Messages are between you and the other person. Our administrators can read them, to look into reports, scams and abuse.",
        ],
      },
      {
        title: "Visitor numbers",
        points: [
          "We count page views ourselves, without cookies and without storing your IP address. We keep the page, country, type of device and the site you came from for up to 400 days.",
          "Your browser remembers your login, language and currency. We don't use advertising or tracking cookies.",
        ],
      },
      {
        title: "Other companies involved",
        points: [
          "Scaleway, in the European Union, runs our servers, stores the photos and backups, and delivers our emails.",
          "Friendly Captcha checks on the login and contact pages that you are not a robot.",
          "OpenStreetMap supplies the map, only after you click to open it.",
          "We don't sell your details.",
        ],
      },
      {
        title: "How long we keep it",
        points: [
          "You can delete your account in your settings. That removes your profile, ads, photos, messages, favourites and ratings straight away.",
          "Backups still contain them for up to 30 days after that.",
          "Photos of an ad you delete are removed after 90 days.",
          "If an account was blocked for abuse, we keep its email address so it can't sign up again.",
        ],
      },
      {
        title: "Your rights",
        points: [
          "You can ask for a copy of your details, or have them corrected or removed. Use the contact form.",
        ],
      },
    ],
  },
  es: {
    intro: "Qué sabe Marketplace.aw de ti, quién lo ve y cómo eliminarlo.",
    sections: [
      {
        title: "Qué guardamos",
        points: [
          "Tu correo electrónico, con el que inicias sesión, y el país desde el que te registraste.",
          "Lo que añades a tu perfil: nombre, foto, zona, idiomas, teléfono y número de WhatsApp.",
          "Tus anuncios y fotos, favoritos, alertas, valoraciones y los mensajes que envías. Quitamos los datos de ubicación de las fotos.",
          "Lo que nos envías con el formulario de contacto o al denunciar un anuncio.",
        ],
      },
      {
        title: "Quién lo ve",
        points: [
          "Todos ven tu nombre, foto, zona, idiomas, valoraciones y anuncios.",
          "Tu teléfono y tu WhatsApp solo se muestran si marcas «Público» en tus ajustes.",
          "Tu correo electrónico no se muestra a otros usuarios.",
          "Los mensajes son entre tú y la otra persona. Nuestros administradores pueden leerlos para investigar denuncias, estafas y abusos.",
        ],
      },
      {
        title: "Número de visitas",
        points: [
          "Contamos las visitas nosotros mismos, sin cookies y sin guardar tu dirección IP. Guardamos la página, el país, el tipo de dispositivo y el sitio del que vienes hasta 400 días.",
          "Tu navegador recuerda tu sesión, el idioma y la moneda. No usamos cookies de publicidad ni de seguimiento.",
        ],
      },
      {
        title: "Otras empresas que participan",
        points: [
          "Scaleway, en la Unión Europea, aloja nuestros servidores, guarda las fotos y las copias de seguridad, y entrega nuestros correos.",
          "Friendly Captcha comprueba en las páginas de inicio de sesión y contacto que no eres un robot.",
          "OpenStreetMap proporciona el mapa, solo después de que hagas clic para abrirlo.",
          "No vendemos tus datos.",
        ],
      },
      {
        title: "Cuánto tiempo lo guardamos",
        points: [
          "Puedes eliminar tu cuenta en tus ajustes. Eso borra de inmediato tu perfil, anuncios, fotos, mensajes, favoritos y valoraciones.",
          "Las copias de seguridad los conservan hasta 30 días más.",
          "Las fotos de un anuncio que borras se eliminan a los 90 días.",
          "Si una cuenta se bloqueó por abuso, guardamos su correo para que no pueda volver a registrarse.",
        ],
      },
      {
        title: "Tus derechos",
        points: [
          "Puedes pedir una copia de tus datos, o que los corrijamos o eliminemos. Usa el formulario de contacto.",
        ],
      },
    ],
  },
};
