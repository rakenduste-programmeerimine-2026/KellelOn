// Veateated, mida vajavad nii server kui ka vaated (praegu ainult SESSION_EXPIRED).
// Sõltuvusteta fail, et kliendikomponent saaks seda importida ilma Supabase'i teegita.

// Sessioon on läinud (nt kustutatud või aegunud), seega selle brauseri asju enam pole.
export const SESSION_EXPIRED =
  "Sessioon on aegunud ja selle brauseri nimekiri pole enam kättesaadav. Värskenda lehte.";
