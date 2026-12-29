// Headline faces for the sketches. They are downloaded only when a sketch uses them.
import { Barlow_Condensed, Bodoni_Moda, Fredoka } from "next/font/google";

const bodoni = Bodoni_Moda({ variable: "--font-luxury", subsets: ["latin"], preload: false });
const fredoka = Fredoka({ variable: "--font-playful", subsets: ["latin"], preload: false });
const barlow = Barlow_Condensed({ variable: "--font-narrow", subsets: ["latin"], weight: ["500", "700"], preload: false });
export const sketchFonts = `${bodoni.variable} ${fredoka.variable} ${barlow.variable}`;
