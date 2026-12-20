// Pengaturan situs (tabel settings). tr:true -> ada pasangan <key>_en
module.exports = {
  groups: [
    {
      title: 'Identitas situs',
      items: [
        { key: 'org_name', label: 'Nama kantor', type: 'text', tr: true, default: 'Kantor Kerjasama Internasional & Nasional (INCO)' },
        { key: 'org_short', label: 'Singkatan', type: 'text', default: 'INCO' },
        { key: 'univ_name', label: 'Nama universitas', type: 'text', tr: true, default: 'Universitas Ibn Khaldun Bogor' },
        { key: 'site_tagline', label: 'Tagline', type: 'text', tr: true, default: 'Membangun jejaring kerjasama untuk kemajuan bersama' },
        { key: 'logo', label: 'Logo (PNG/JPG, latar transparan lebih baik)', type: 'image' },
        { key: 'main_site_url', label: 'Website utama universitas', type: 'url', default: 'https://uika-bogor.ac.id' },
        { key: 'meta_description', label: 'Deskripsi untuk mesin pencari (SEO)', type: 'textarea', tr: true },
        { key: 'footer_about', label: 'Teks tentang di footer', type: 'textarea', tr: true },
      ],
    },
    {
      title: 'Kontak',
      items: [
        { key: 'address', label: 'Alamat kantor', type: 'textarea', tr: true, default: 'Jl. KH. Sholeh Iskandar Km.2 Kd. Badak Bogor' },
        { key: 'email', label: 'Email resmi', type: 'email', default: 'humas@uika-bogor.ac.id' },
        { key: 'phone', label: 'Telepon', type: 'text', default: '+628111174045' },
        { key: 'whatsapp', label: 'Nomor WhatsApp (format internasional tanpa +, mis. 628111174045)', type: 'text', default: '628111174045' },
        { key: 'office_hours', label: 'Jam operasional', type: 'textarea', tr: true, default: 'Senin–Jumat, 08.00–16.00 WIB' },
        { key: 'map_lat', label: 'Lintang lokasi kantor', type: 'text', default: '-6.5944' },
        { key: 'map_lng', label: 'Bujur lokasi kantor', type: 'text', default: '106.7892' },
        { key: 'contact_notify_email', label: 'Email penerima notifikasi pesan & pengajuan (opsional)', type: 'email' },
      ],
    },
    {
      title: 'Media sosial',
      items: [
        { key: 'instagram', label: 'Instagram (URL)', type: 'url' },
        { key: 'linkedin', label: 'LinkedIn (URL)', type: 'url' },
        { key: 'youtube', label: 'YouTube (URL)', type: 'url' },
        { key: 'facebook', label: 'Facebook (URL)', type: 'url' },
        { key: 'x_twitter', label: 'X / Twitter (URL)', type: 'url' },
      ],
    },
    {
      title: 'Beranda',
      items: [
        { key: 'home_intro', label: 'Kalimat pengantar di bawah statistik', type: 'textarea', tr: true },
        { key: 'home_video_url', label: 'Video profil INCO (YouTube)', type: 'url' },
        { key: 'cta_primary_label', label: 'Tombol cepat 1 — teks', type: 'text', tr: true, default: 'Ajukan Kerjasama' },
        { key: 'cta_primary_url', label: 'Tombol cepat 1 — tautan', type: 'text', default: '/kerjasama/ajukan' },
        { key: 'cta_secondary_label', label: 'Tombol cepat 2 — teks', type: 'text', tr: true, default: 'Daftar Program' },
        { key: 'cta_secondary_url', label: 'Tombol cepat 2 — tautan', type: 'text', default: '/program/outbound' },
      ],
    },
  ],
};
