import type {
  DietaryTag,
  MenuItemModifier,
  MenuItemVariant,
  MenuStation,
  PricingUnit,
} from "@/lib/menu-helpers";
import type { NewMenuItem } from "./schema";

export type MenuCategory =
  | "starters"
  | "mains"
  | "desserts"
  | "non_alcohol_drinks"
  | "alcohol_drinks";

export type SampleMenuItem = Omit<NewMenuItem, "id" | "createdAt"> & {
  category: MenuCategory;
  pricingUnit: PricingUnit;
  minQuantity: number;
  maxQuantity: number;
  quickCounts: number[];
  variants: MenuItemVariant[];
  imageUrl: string | null;
  station: MenuStation;
  dietaryTags: DietaryTag[];
  modifiers: MenuItemModifier[];
  availableFrom: string | null;
  availableUntil: string | null;
};

export const sampleMenuItems: SampleMenuItem[] = [
  {
    slug: "adjarian-khachapuri",
    category: "mains",
    priceGel: "18.00",
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 30,
    quickCounts: [],
    variants: [
      {
        key: "small",
        labelEn: "Small",
        labelKa: "პატარა",
        labelRu: "Маленький",
        priceGel: "18.00",
      },
      {
        key: "medium",
        labelEn: "Medium",
        labelKa: "საშუალო",
        labelRu: "Средний",
        priceGel: "24.00",
      },
      {
        key: "large",
        labelEn: "Large",
        labelKa: "დიდი",
        labelRu: "Большой",
        priceGel: "32.00",
      },
    ],
    imageUrl: "/images/signature-khachapuri.webp",
    station: "kitchen",
    dietaryTags: ["vegetarian", "dairy", "signature"],
    modifiers: [
      {
        key: "extra-sulguni",
        labelEn: "Extra Sulguni Cheese",
        labelKa: "დამატებითი სულგუნი",
        labelRu: "Доп. сыр сулугуни",
        priceDeltaGel: "4.00",
      },
      {
        key: "double-egg-yolk",
        labelEn: "Double Egg Yolk",
        labelKa: "ორმაგი კვერცხის გული",
        labelRu: "Двойной желток",
        priceDeltaGel: "2.00",
      },
    ],
    availableFrom: null,
    availableUntil: null,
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
    priceGel: "2.00",
    pricingUnit: "piece",
    minQuantity: 5,
    maxQuantity: 100,
    quickCounts: [5, 10, 15, 20],
    variants: [
      {
        key: "boiled",
        labelEn: "Boiled",
        labelKa: "მოხარშული",
        labelRu: "Варёные",
        priceGel: "2.00",
      },
      {
        key: "fried",
        labelEn: "Pan-Fried",
        labelKa: "შემწვარი",
        labelRu: "Жареные",
        priceGel: "2.40",
      },
    ],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["pork", "signature"],
    modifiers: [
      {
        key: "no-cilantro",
        labelEn: "No Cilantro",
        labelKa: "ქინძის გარეშე",
        labelRu: "Без кинзы",
        priceDeltaGel: "0.00",
      },
      {
        key: "extra-pepper",
        labelEn: "Extra Black Pepper",
        labelKa: "მეტი შავი პილპილი",
        labelRu: "Больше чёрного перца",
        priceDeltaGel: "0.00",
      },
      {
        key: "matsoni-cream",
        labelEn: "Matsoni Sour Cream",
        labelKa: "მაწვნის სოუსი",
        labelRu: "Соус из мацони",
        priceDeltaGel: "3.00",
      },
    ],
    availableFrom: null,
    availableUntil: null,
    isFeatured: true,
    isAvailable: true,
    nameKa: "ქალაქური ხინკალი",
    nameRu: "Городские хинкали",
    nameEn: "Kalakuri Khinkali",
    descriptionKa:
      "ხელით მოხვეული წვნიანი ხინკალი საქონლისა და ღორის ხორცით, ქინძითა და სანელებლებით.",
    descriptionRu:
      "Сочные хинкали ручной лепки с говядиной, свининой, свежей кинзой и ароматными специями.",
    descriptionEn:
      "Hand-pleated juicy dumplings with spiced beef and pork, fresh cilantro, and aromatic broth.",
  },
  {
    slug: "khinkali-mokhevuri",
    category: "mains",
    priceGel: "2.00",
    pricingUnit: "piece",
    minQuantity: 5,
    maxQuantity: 100,
    quickCounts: [5, 10, 15, 20],
    variants: [],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["pork"],
    modifiers: [
      {
        key: "extra-pepper",
        labelEn: "Extra Black Pepper",
        labelKa: "მეტი შავი პილპილი",
        labelRu: "Больше чёрного перца",
        priceDeltaGel: "0.00",
      },
      {
        key: "matsoni-cream",
        labelEn: "Matsoni Sour Cream",
        labelKa: "მაწვნის სოუსი",
        labelRu: "Соус из мацони",
        priceDeltaGel: "3.00",
      },
    ],
    availableFrom: null,
    availableUntil: null,
    isFeatured: false,
    isAvailable: true,
    nameKa: "მთიულური ხინკალი",
    nameRu: "Хинкали по-горски (Мтиулури)",
    nameEn: "Mountain Khinkali (Mtiuluri)",
    descriptionKa:
      "ტრადიციული მთიულური ხინკალი საქონლისა და ღორის ხორცით, მწვანილის გარეშე, ძირათი და შავი პილპილით.",
    descriptionRu:
      "Традиционные горские хинкали с говядиной и свининой без зелени, с зирой и чёрным перцем.",
    descriptionEn:
      "Traditional highland dumplings with beef and pork, caraway, and cracked black pepper — no herbs.",
  },
  {
    slug: "khinkali-cheese",
    category: "mains",
    priceGel: "1.80",
    pricingUnit: "piece",
    minQuantity: 5,
    maxQuantity: 100,
    quickCounts: [5, 10, 15, 20],
    variants: [],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["vegetarian", "dairy"],
    modifiers: [
      {
        key: "matsoni-cream",
        labelEn: "Matsoni Sour Cream",
        labelKa: "მაწვნის სოუსი",
        labelRu: "Соус из мацони",
        priceDeltaGel: "3.00",
      },
    ],
    availableFrom: null,
    availableUntil: null,
    isFeatured: false,
    isAvailable: true,
    nameKa: "ყველის ხინკალი",
    nameRu: "Хинкали с сыром",
    nameEn: "Cheese Khinkali",
    descriptionKa:
      "ნაზ ცომში მოხვეული იმერული და სულგუნის ყველის დნობადი შიგთავსი.",
    descriptionRu:
      "Нежные хинкали с тягучей начинкой из имеретинского сыра и сулугуни.",
    descriptionEn:
      "Silky hand-pleated dumplings filled with melted Imeretian and Sulguni cheeses.",
  },
  {
    slug: "pkhali-trio",
    category: "starters",
    priceGel: "19.50",
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 50,
    quickCounts: [],
    variants: [],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["vegan", "vegetarian", "gluten_free", "nuts"],
    modifiers: [],
    availableFrom: null,
    availableUntil: null,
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
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 50,
    quickCounts: [],
    variants: [],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["vegan", "vegetarian", "gluten_free", "nuts"],
    modifiers: [],
    availableFrom: null,
    availableUntil: null,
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
    priceGel: "22.00",
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 30,
    quickCounts: [],
    variants: [
      {
        key: "half",
        labelEn: "Half Chicken",
        labelKa: "ნახევარი წიწილა",
        labelRu: "Половина цыплёнка",
        priceGel: "22.00",
      },
      {
        key: "whole",
        labelEn: "Whole Chicken",
        labelKa: "მთლიანი წიწილა",
        labelRu: "Целый цыплёнок",
        priceGel: "36.00",
      },
    ],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["gluten_free", "dairy", "signature"],
    modifiers: [
      {
        key: "extra-garlic-sauce",
        labelEn: "Extra Garlic Sauce",
        labelKa: "დამატებითი ნივრის სოუსი",
        labelRu: "Доп. чесночный соус",
        priceDeltaGel: "3.00",
      },
    ],
    availableFrom: null,
    availableUntil: null,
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
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 50,
    quickCounts: [],
    variants: [],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["gluten_free"],
    modifiers: [
      {
        key: "extra-tkemali",
        labelEn: "Extra Tkemali Sauce",
        labelKa: "დამატებითი ტყემალი",
        labelRu: "Доп. соус ткемали",
        priceDeltaGel: "2.50",
      },
    ],
    availableFrom: null,
    availableUntil: null,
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
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 50,
    quickCounts: [],
    variants: [],
    imageUrl: null,
    station: "kitchen",
    dietaryTags: ["vegan", "vegetarian", "gluten_free", "nuts"],
    modifiers: [],
    availableFrom: null,
    availableUntil: null,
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
    category: "alcohol_drinks",
    priceGel: "16.00",
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 30,
    quickCounts: [],
    variants: [
      {
        key: "glass",
        labelEn: "Glass 150 ml",
        labelKa: "ჭიქა (150 მლ)",
        labelRu: "Бокал (150 мл)",
        priceGel: "16.00",
      },
      {
        key: "carafe",
        labelEn: "Carafe 500 ml",
        labelKa: "გრაფინი (500 მლ)",
        labelRu: "Графин (500 мл)",
        priceGel: "45.00",
      },
      {
        key: "bottle",
        labelEn: "Bottle 750 ml",
        labelKa: "ბოთლი (750 მლ)",
        labelRu: "Бутылка (750 мл)",
        priceGel: "68.00",
      },
    ],
    imageUrl: "/images/qvevri-wine.jpg",
    station: "bar",
    dietaryTags: ["vegan", "vegetarian", "gluten_free", "signature"],
    modifiers: [],
    availableFrom: null,
    availableUntil: null,
    isFeatured: true,
    isAvailable: true,
    nameKa: "საფერავი ქვევრის",
    nameRu: "Саперави из квеври",
    nameEn: "Qvevri Saperavi",
    descriptionKa:
      "კახური მშრალი წითელი ღვინო მაყვლის, ალუბლისა და მსუბუქი მუხის ტონებით.",
    descriptionRu:
      "Кахетинское сухое красное вино с нотами ежевики, спелой вишни и мягкого дуба.",
    descriptionEn:
      "Kakhetian dry amber-aged red wine featuring blackberry, dark cherry, and gentle spice notes.",
  },
  {
    slug: "tarragon-lemonade",
    category: "non_alcohol_drinks",
    priceGel: "8.50",
    pricingUnit: "portion",
    minQuantity: 1,
    maxQuantity: 30,
    quickCounts: [],
    variants: [
      {
        key: "glass",
        labelEn: "Glass 300 ml",
        labelKa: "ჭიქა (300 მლ)",
        labelRu: "Стакан (300 мл)",
        priceGel: "8.50",
      },
      {
        key: "pitcher",
        labelEn: "Pitcher 1 L",
        labelKa: "დოქი (1 ლ)",
        labelRu: "Кувшин (1 л)",
        priceGel: "22.00",
      },
    ],
    imageUrl: null,
    station: "bar",
    dietaryTags: ["vegan", "vegetarian", "gluten_free"],
    modifiers: [
      {
        key: "extra-ice",
        labelEn: "Extra Ice",
        labelKa: "მეტი ყინული",
        labelRu: "Больше льда",
        priceDeltaGel: "0.00",
      },
      {
        key: "no-ice",
        labelEn: "No Ice",
        labelKa: "ყინულის გარეშე",
        labelRu: "Без льда",
        priceDeltaGel: "0.00",
      },
    ],
    availableFrom: null,
    availableUntil: null,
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
