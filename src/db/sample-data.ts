import type { NewMenuItem } from "./schema";

export type MenuCategory = "starters" | "mains" | "desserts" | "drinks";

export type SampleMenuItem = Omit<NewMenuItem, "id" | "createdAt"> & {
  category: MenuCategory;
};

export const sampleMenuItems: SampleMenuItem[] = [
  {
    slug: "adjarian-khachapuri",
    category: "mains",
    priceGel: "24.00",
    isFeatured: true,
    isAvailable: true,
    nameKa: "აჭარული ხაჭაპური",
    nameRu: "Аджарский хачапури",
    nameEn: "Adjarian Khachapuri",
    descriptionKa:
      "ღუმელში გამომცხვარი ნავისებრი ცომი იმერული და სულგუნის ყველით, კვერცხითა და კარაქით.",
    descriptionRu:
      "Лодочка из воздушного теста с имеретинским сыром и сулугуни, яйцом и сливочным маслом.",
    descriptionEn:
      "Oven-baked boat-shaped bread filled with melted Imeretian and Sulguni cheeses, egg yolk, and butter.",
  },
  {
    slug: "khinkali-kalakuri",
    category: "mains",
    priceGel: "18.00",
    isFeatured: true,
    isAvailable: true,
    nameKa: "ქალაქური ხინკალი (10 ც.)",
    nameRu: "Городские хинкали (10 шт.)",
    nameEn: "Kalakuri Khinkali (10 pcs)",
    descriptionKa:
      "ხელით მოხვეული წვნიანი ხინკალი საქონლისა და ღორის ხორცით, ქინძითა და სანელებლებით.",
    descriptionRu:
      "Сочные хинкали ручной лепки с говядиной, свининой, свежей кинзой и ароматными специями.",
    descriptionEn:
      "Hand-pleated juicy dumplings with spiced beef and pork, fresh cilantro, and aromatic broth.",
  },
  {
    slug: "pkhali-trio",
    category: "starters",
    priceGel: "19.50",
    isFeatured: true,
    isAvailable: true,
    nameKa: "ფხალის ასორტი",
    nameRu: "Ассорти пхали",
    nameEn: "Pkhali Trio",
    descriptionKa:
      "ისპანახის, ჭარხლისა და მწვანე ლობიოს ფხალი ნიგვზით, ბროწეულის მარცვლებითა და მჭადით.",
    descriptionRu:
      "Пхали из шпината, свёклы и стручковой фасоли с грецким орехом, гранатом и горячим мчади.",
    descriptionEn:
      "Spinach, beetroot, and green bean walnut pâtés topped with pomegranate seeds and warm cornbread.",
  },
  {
    slug: "eggplant-walnut-rolls",
    category: "starters",
    priceGel: "17.00",
    isFeatured: false,
    isAvailable: true,
    nameKa: "ბადრიჯანი ნიგვზით",
    nameRu: "Баклажаны с орехами",
    nameEn: "Eggplant Walnut Rolls",
    descriptionKa:
      "შემწვარი ბადრიჯნის თხელი ფენები ნიგვზისა და ნივრის სუნელოვანი შიგთავსით.",
    descriptionRu:
      "Тонкие ломтики обжаренного баклажана с пряной пастой из грецкого ореха и чеснока.",
    descriptionEn:
      "Delicate grilled eggplant slices rolled with spiced garlic walnut paste and herbs.",
  },
  {
    slug: "shkmeruli",
    category: "mains",
    priceGel: "29.00",
    isFeatured: false,
    isAvailable: true,
    nameKa: "შქმერული",
    nameRu: "Шкмерули",
    nameEn: "Shkmeruli",
    descriptionKa:
      "კეცზე შემწვარი ქათამი ნაზ ნივრიან-ნაღებიან სოუსში, კლასიკური რაჭული რეცეპტით.",
    descriptionRu:
      "Цыплёнок на кеци в нежном чесночно-сливочном соусе по классическому рачинскому рецепту.",
    descriptionEn:
      "Crispy roasted chicken served sizzling in a velvety garlic cream sauce, Racha style.",
  },
  {
    slug: "grilled-river-trout",
    category: "mains",
    priceGel: "28.00",
    isFeatured: false,
    isAvailable: true,
    nameKa: "მაყალზე შემწვარი კალმახი",
    nameRu: "Форель на мангале",
    nameEn: "Grilled River Trout",
    descriptionKa:
      "ახალი კალმახი ტყემლისა და ბროწეულის სოუსით, შემწვარი ბოსტნეულითა და ლიმონით.",
    descriptionRu:
      "Свежая форель на углях с соусом ткемали, гранатом, печёными овощами и лимоном.",
    descriptionEn:
      "Fresh charcoal-grilled trout paired with plum tkemali glaze, roasted vegetables, and lemon.",
  },
  {
    slug: "pelamushi",
    category: "desserts",
    priceGel: "12.00",
    isFeatured: false,
    isAvailable: true,
    nameKa: "ფელამუში ნიგვზით",
    nameRu: "Пеламуши с орехами",
    nameEn: "Pelamushi with Walnuts",
    descriptionKa:
      "ტრადიციული ყურძნის წვენის დესერტი სიმინდის ფქვილითა და მოხალული ნიგვზით.",
    descriptionRu:
      "Традиционный десерт из виноградного сока с кукурузной мукой и обжаренным грецким орехом.",
    descriptionEn:
      "Traditional grape-must pudding lightly thickened with cornmeal and crowned with toasted walnuts.",
  },
  {
    slug: "saperavi-qvevri",
    category: "drinks",
    priceGel: "16.00",
    isFeatured: true,
    isAvailable: true,
    nameKa: "საფერავი ქვევრის (ჭიქა)",
    nameRu: "Саперави из квеври (бокал)",
    nameEn: "Qvevri Saperavi (Glass)",
    descriptionKa:
      "კახური მშრალი წითელი ღვინო მაყვლის, ალუბლისა და მსუბუქი მუხის ტონებით.",
    descriptionRu:
      "Кахетинское сухое красное вино с нотами ежевики, спелой вишни и мягкого дуба.",
    descriptionEn:
      "Kakhetian dry amber-aged red wine featuring blackberry, dark cherry, and gentle spice notes.",
  },
  {
    slug: "tarragon-lemonade",
    category: "drinks",
    priceGel: "8.50",
    isFeatured: false,
    isAvailable: true,
    nameKa: "სახლის ტარხუნის ლიმონათი",
    nameRu: "Домашний тархун",
    nameEn: "Homemade Tarragon Lemonade",
    descriptionKa:
      "გამაგრილებელი ლიმონათი ცოცხალი ტარხუნის, ლაიმისა და მინერალური წყლით.",
    descriptionRu:
      "Освежающий лимонад из свежего тархуна, лайма и газированной минеральной воды.",
    descriptionEn:
      "Refreshing house-made sparkling lemonade infused with fresh tarragon and lime.",
  },
];
