import fs from "fs";
import path from "path";

// Generates a 720-row synthetic labelled dataset (DA-5) with explicit `template_group`
// so train/validation/test splits never leak near-identical templates.
// Every row is explicitly tagged is_synthetic=true.
const templates: Record<string, { ambiguous: string[]; concrete: string[] }> = {
  website: {
    ambiguous: [
      "I need a modern website for my business as soon as possible.",
      "Make the landing page look attractive, clean, and user-friendly.",
      "We want an affordable WordPress site that feels professional and fast.",
      "The homepage should be sleek, engaging, and easy to manage.",
      "Build a simple website with a nice design and etc.",
      "Our web app needs to be scalable, secure, and ready soon.",
      "Need a modern website for my bakery completed ASAP within an affordable budget.",
      "Can you create a clean, responsive company portal quickly?",
      "Looking for a basic storefront that looks good and is easy to use.",
      "We want an innovative marketing site with seamless transitions and more.",
      "Refresh our outdated webpage so it feels sleek and professional.",
      "Build a flexible web presence that loads fast and looks nice.",
    ],
    concrete: [
      "Build a 5-page marketing website in Next.js deployed on Vercel by May 10, 2026.",
      "Include a HubSpot contact form and Stripe checkout for our $49/mo web plan.",
      "Client will provide all website copy and brand photography by April 15, 2026.",
      "Budget for the Shopify storefront website is $3,500 with 2 revision rounds.",
      "We already own the website domain and AWS web hosting account.",
      "Website pages required: Home, About, Services, Pricing, Blog, and Contact.",
      "Deliver a 4-page clinic website with an online enquiry form by June 1, 2026.",
      "Website includes a product catalogue and Mailchimp signup for $2,200.",
      "Deploy static landing page on Netlify with Google Analytics by July 10, 2026.",
      "Include 3 web pages (Home, Menu, Contact) and 2 revision cycles within $1,400.",
      "We will supply all website SVG illustrations and written copy before May 5, 2026.",
      "Build a Webflow website with CMS blog editing and GDPR cookie banner for $2,800.",
    ],
  },
  mobile_app: {
    ambiguous: [
      "We want an engaging, fast mobile app for iOS and Android ASAP.",
      "The app must be super intuitive, modern, and user-friendly.",
      "Looking for an affordable cross-platform mobile app built quick.",
      "Make the onboarding flow seamless, clean, and innovative.",
      "Build a basic mobile app that feels sleek and professional.",
      "Need a scalable mobile application ready as soon as possible.",
      "Create a simple fitness tracker phone app that looks attractive.",
      "We need a flexible mobile companion app with notifications and more.",
      "Want a high quality iPhone app delivered soon at a cheap price.",
      "Build a good mobile ordering app that is easy to manage.",
      "Design a responsive Android app with nice charts etc.",
      "Our startup needs a secure mobile MVP launched quickly.",
    ],
    concrete: [
      "Develop an iOS and Android mobile app in Flutter with email and Google sign-in.",
      "Mobile app requires push notifications and offline SQLite storage sync.",
      "Target TestFlight iOS beta build by August 1, 2026 with a $9,000 app budget.",
      "Client owns both Apple Developer and Google Play mobile publisher accounts.",
      "Mobile application includes monthly Stripe subscription and 4 core screens.",
      "Android-only mobile barcode scanner app connecting to our REST API.",
      "Build an iOS React Native app with Apple Sign-In and 6 screens by July 15, 2026.",
      "Mobile app budget is $6,500 for 2 milestone phases covering auth and logs.",
      "Deliver signed Android APK and App Store Connect build by June 20, 2026.",
      "Mobile client syncs records via Supabase Auth and push alerts on iOS and Android.",
      "Mobile app includes QR ticket scanning and offline cache for $5,200.",
      "Target Google Play Store release on September 5, 2026 with client app icons.",
    ],
  },
  logo: {
    ambiguous: [
      "Design a modern, attractive logo for our startup as soon as possible.",
      "We need a clean, simple, high quality brand identity.",
      "Make the wordmark look professional, sleek, and affordable.",
      "Looking for a nice emblem logo delivered quick.",
      "Create an innovative logo refresh that feels engaging and modern.",
      "Want a basic logo package that is good and cheap.",
      "Need a flexible brand mark for web and print ready soon.",
      "Design a user-friendly visual identity with icons and more.",
      "Our bakery needs a clean, memorable logo ASAP.",
      "Create a sleek monogram that looks professional etc.",
      "We want a simple brand refresh completed quickly on an affordable budget.",
      "Build an attractive studio crest that feels modern and clean.",
    ],
    concrete: [
      "Deliver a minimalist wordmark logo in SVG, EPS, and transparent PNG formats.",
      "Provide 3 initial logo concepts and 2 logo revision rounds by June 5, 2026.",
      "Include light and dark monochrome logo color variations for web and print.",
      "Budget for the Fintech monogram logo rebrand is $1,200.",
      "Logo will be used on website headers, favicons, and product packaging.",
      "Final vector logo source files (.ai and .svg) due May 20, 2026.",
      "Deliver 2 emblem logo directions and CMYK print PDF files for $850.",
      "Provide primary brand icon mark, horizontal logo lockup, and favicon PNG by May 14, 2026.",
      "Client will supply brand name spelling and Pantone palette for the logo by April 22, 2026.",
      "Include 3 logo revision cycles and font license list within $1,500 budget.",
      "Export transparent logo PNGs at 512px and 1024px plus vector SVG master.",
      "Target delivery date for logo and brand mark handoff is June 18, 2026.",
    ],
  },
  video: {
    ambiguous: [
      "We need an engaging, sleek explainer video ready ASAP.",
      "Edit our social reels so they look modern, fast, and professional.",
      "Looking for high quality product videos at an affordable price.",
      "Make a simple, attractive launch video delivered soon.",
      "Need innovative motion graphics and clean cuts quickly.",
      "Create a nice promotional video with captions and more.",
      "Produce a basic brand reel that feels good and cheap.",
      "Want a seamless product walkthrough video ready as soon as possible.",
      "Edit a quick YouTube promo that looks sleek etc.",
      "Need a flexible social video package delivered fast.",
      "Create an engaging teaser clip on an affordable budget.",
      "Make our testimonial footage look clean and professional.",
    ],
    concrete: [
      "Produce one 90-second 16:9 explainer video in 1080p MP4 format.",
      "Edit 4 vertical 9:16 video Reels of 30 seconds each with burned-in subtitles.",
      "Client will provide raw camera video footage and approved voiceover script.",
      "First video rough cut due May 18, 2026 and final MP4 export due May 25, 2026.",
      "Video editing budget is $1,800 including 2 rough-cut revision rounds.",
      "Video deliverables include YouTube 4K master and LinkedIn 1:1 cutdown.",
      "Export 3 TikTok 9:16 video clips of 45 seconds with SRT captions by June 8, 2026.",
      "Budget for motion graphics video package is $1,250 with 1 rough cut.",
      "Client supplies product screen video recordings and licensed MP3 audio track.",
      "Deliver H.264 MP4 video master in 1920x1080 resolution by July 3, 2026.",
      "Edit 2 product demo videos (60 seconds each) for $950.",
      "Include English video subtitles and YouTube thumbnail exports by May 29, 2026.",
    ],
  },
  general: {
    ambiguous: [
      "We need a flexible, seamless workflow solution as soon as possible.",
      "Prepare a good, clean consulting report that is easy to use.",
      "Looking for an affordable, professional project setup delivered fast.",
      "Need something simple and user-friendly for our internal team.",
      "Help us build a scalable, high quality process soon.",
      "Create a basic documentation package etc. at a cheap rate.",
      "Want an innovative operations playbook delivered ASAP.",
      "Build a sleek internal checklist system that is easy to manage.",
      "Looking for a quick, attractive proposal deck and more.",
      "Need a secure, modern handoff workflow within an affordable budget.",
      "Provide a clean knowledge base structure ready quickly.",
      "Help organize our team SOPs so everything is simple and nice.",
    ],
    concrete: [
      "Deliver a technical audit PDF report and 2-hour consulting walkthrough by July 1, 2026.",
      "Budget is $2,000 for 20 hours of CRM migration consulting.",
      "Client will supply admin credentials and CSV exports for the audit before May 1, 2026.",
      "Consulting scope excludes ongoing monthly support after final report sign-off.",
      "Project acceptance requires passing the 12-item automated QA checklist.",
      "Deliverables include operations runbook, SOP documentation, and 2 revision cycles.",
      "Complete Salesforce CSV data migration and field mapping for 5,000 contacts by June 12, 2026.",
      "Fixed budget is $1,600 for 10 SOP markdown documents and 1 consulting call.",
      "Client provides Notion workspace access for workflow audit by April 28, 2026.",
      "Deliver weekly Friday status report PDF and workflow diagram by May 22, 2026.",
      "Includes 15 hours of QA audit testing and documentation for $1,350.",
      "Internal team training workshop slides (20 slides) due August 4, 2026.",
    ],
  },
};

const modifiers = [
  "",
  " Thanks!",
  " Please let us know.",
  " We are ready to start.",
  " Please confirm availability.",
  " Let me know next steps.",
];

const rows: string[] = [
  "id,text,is_ambiguous,project_type,is_synthetic,template_group",
];
let idx = 1;
let groupIdx = 1;

for (const [ptype, buckets] of Object.entries(templates)) {
  for (const s of buckets.ambiguous) {
    const groupId = `${ptype}_amb_${groupIdx++}`;
    for (const mod of modifiers) {
      const text = `${s}${mod}`.replace(/"/g, '""');
      rows.push(`${idx},"${text}",1,${ptype},true,${groupId}`);
      idx += 1;
    }
  }
  for (const s of buckets.concrete) {
    const groupId = `${ptype}_con_${groupIdx++}`;
    for (const mod of modifiers) {
      const text = `${s}${mod}`.replace(/"/g, '""');
      rows.push(`${idx},"${text}",0,${ptype},true,${groupId}`);
      idx += 1;
    }
  }
}

const outPath = path.resolve(process.cwd(), "ml/datasets/labelled_sentences.csv");
fs.writeFileSync(outPath, rows.join("\n"), "utf8");
console.log(
  `Wrote ${idx - 1} synthetic labelled rows (${groupIdx - 1} template groups) to ${outPath}`
);
