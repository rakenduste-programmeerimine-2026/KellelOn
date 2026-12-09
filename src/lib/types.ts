// API leping frontendi ja backendi vahel (#2).
// Muutmine vajab backendi ja frontendi kokkulepet (vt AGENTS.md).

export type Loan = {
  id: string;
  item: string; // mis, 1–80 märki
  borrower: string; // kellele, 1–50 märki
  lentOn: string; // YYYY-MM-DD (Eesti aja järgi), mitte tulevikus
  returnedAt: string | null; // ISO aeg, null = veel väljas
};

// error on alati eesti keeles ja kasutajale näitamiseks sobiv.
export type Result<T> = { ok: true; data: T } | { ok: false; error: string };

export type LoanInput = {
  item: string;
  borrower: string;
  lentOn?: string; // puudub või tühi = täna
  // #27: ühe lisamise võti (uuid). Sama võtmega kordus ei loo teist rida, vaid tagastab olemasoleva.
  requestId?: string;
};
