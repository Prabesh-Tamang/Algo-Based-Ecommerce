import { Product } from "../../models/Product.js";
import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
dotenv.config();

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

const searchProducts = async (req, res) => {
  try {
    const keyword = req.query.q?.trim();

    if (!keyword) {
      console.log("🔴 Search aborted: Empty keyword.");
      return res.status(400).json({
        success: false,
        message: "Please enter a search keyword.",
        data: [],
      });
    }

    const isNatural = detectNaturalLanguage(keyword);
    console.log(`📍 Detected search: ${isNatural ? "AI-enhanced" : "Direct"}`);

    if (!isNatural) {
      const directResults = await getDirectSearchResults(keyword);
      console.log(`✅ Normal Search Used. Matches: ${directResults.length}`);
      return res.status(200).json({
        success: true,
        message: directResults.length
          ? "Products found"
          : "No matching results",
        data: directResults,
        searchType: "direct",
      });
    }

    const aiResults = await handleAIEnhancedSearch(keyword);
    console.log(`✅ AI Search Used. Matches: ${aiResults.data.length}`);
    return res.status(200).json(aiResults);
  } catch (err) {
    console.error("🚨 Search Error:", err);
    return res.status(500).json({
      success: false,
      message: "Something went wrong.",
      error: err.message,
    });
  }
};

function detectNaturalLanguage(query) {
  const grammarTriggers = [
    "more than",
    "less than",
    "greater than",
    "under",
    "above",
    "around",
    "between",
    "with",
    "in",
    "want",
    "looking for",
    "need",
    "budget",
    "recommend",
    "style",
    "design",
  ];
  const wordCount = query.trim().split(/\s+/).length;
  return (
    wordCount > 3 ||
    grammarTriggers.some((phrase) => query.toLowerCase().includes(phrase))
  );
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function getDirectSearchResults(keyword) {
  const regex = new RegExp(escapeRegex(keyword), "i");

  return await Product.find({
    $or: [
      { title: regex },
      { description: regex },
      { category: regex },
      { brand: regex },
    ],
    totalStock: { $gt: 0 },
  })
    .sort({ wilsonScore: -1 }) // prioritize high-quality
    .limit(20)
    .lean();
}

async function handleAIEnhancedSearch(query) {
  const products = await Product.find({ totalStock: { $gt: 0 } })
    .limit(150)
    .select(
      "_id title description category brand price salePrice totalStock averageReview wilsonScore positiveReviews",
    )
    .lean();

  const prompt = buildAIPrompt(query, products);

  try {
    const result = await model.generateContent(prompt);
    const tokensUsed = result.usageMetadata?.totalTokens || "N/A";

    console.log(`🧠 Gemini AI used with prompt tokens: ${tokensUsed}`);

    const jsonText = cleanJsonResponse(result.response.text());
    const parsed = JSON.parse(jsonText);

    const validIds = parsed.products.map((p) => p._id);

    const aiResults = await Product.find({
      _id: { $in: validIds },
      totalStock: { $gt: 0 },
    })
      .sort({ wilsonScore: -1 })
      .limit(12)
      .lean();

    return {
      success: true,
      message: parsed.message || "AI-enhanced results",
      data: aiResults,
      searchType: "ai_enhanced",
    };
  } catch (err) {
    console.error("⚠️ AI fallback triggered:", err.message);
    const fallbackResults = await getDirectSearchResults(query);
    return {
      success: true,
      message: "AI failed. Showing best effort results.",
      data: fallbackResults,
      searchType: "fallback",
    };
  }
}

function buildAIPrompt(query, products) {
  return `
You are a smart Nepali eCommerce assistant.

The user searched: "${query}"
You need to recommend the most relevant products from this list, even if the query has spelling errors or is written in natural/grammatical language.

Match based on:
- title, category, brand, description
- filters like price, salePrice, popularity, review quality (wilsonScore, averageReview)
- prioritize in-stock products with better ratings
- match "cheap" = under NPR 2000, "expensive" = over NPR 5000
- detect color/style/size where possible

Return max 12 product _id in JSON format:
{
  "query": "...",
  "products": [
    { "_id": "...", "title": "...", "salePrice": ..., "averageReview": ..., "wilsonScore": ... }
  ],
  "message": "Optional message like 'showing similar to red dress under 5000'"
}

Products:
[
${products
  .map((p) => {
    return `{
      "_id": "${p._id}",
      "title": "${p.title}",
      "category": "${p.category}",
      "brand": "${p.brand}",
      "price": ${p.price},
      "salePrice": ${p.salePrice || p.price},
      "averageReview": ${p.averageReview || 0},
      "wilsonScore": ${p.wilsonScore || 0},
      "positiveReviews": ${p.positiveReviews || 0},
      "description": "${(p.description || "").slice(0, 60)}"
    }`;
  })
  .join(",\n")}
]
  `.trim();
}

function cleanJsonResponse(text) {
  return text.replace(/```json|```/g, "").trim();
}

export default searchProducts;

//okok but typo error✅

// import { Product } from "../../models/Product.js";
// import { GoogleGenerativeAI } from "@google/generative-ai";
// import Typo from "typo-js";
// import dotenv from "dotenv";
// dotenv.config();

// // Load dictionary
// const dictionary = new Typo("en_US");

// const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
// const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

// const searchProducts = async (req, res) => {
//   try {
//     let keyword = req.query.q?.trim();
//     if (!keyword) {
//       console.log("🔴 Empty keyword");
//       return res
//         .status(400)
//         .json({ success: false, message: "Empty search query", data: [] });
//     }

//     const originalKeyword = keyword;
//     let results = await getDirectSearchResults(keyword);

//     if (results.length >= 3) {
//       console.log(`✅ Direct Search used for: "${originalKeyword}"`);
//       return res.status(200).json({
//         success: true,
//         message: "Direct match",
//         data: results,
//         searchType: "direct",
//       });
//     }

//     // 🔍 Try fuzzy correction if not matched
//     const corrected = correctSpelling(keyword);
//     if (corrected && corrected !== keyword) {
//       console.log(`🔄 Corrected "${keyword}" to "${corrected}"`);
//       keyword = corrected;
//       results = await getDirectSearchResults(corrected);
//       if (results.length > 0) {
//         return res.status(200).json({
//           success: true,
//           message: `Showing results for "${corrected}"`,
//           data: results,
//           searchType: "corrected",
//         });
//       }
//     }

//     // 🤖 Gemini AI fallback
//     const aiResults = await handleAIEnhancedSearch(originalKeyword);
//     return res.status(200).json(aiResults);
//   } catch (err) {
//     console.error("🚨 Search Error:", err.message);
//     return res
//       .status(500)
//       .json({ success: false, message: "Search failed", error: err.message });
//   }
// };

// function correctSpelling(word) {
//   const words = word.split(" ");
//   const corrected = words.map((w) =>
//     dictionary.check(w) ? w : dictionary.suggest(w)[0] || w,
//   );
//   return corrected.join(" ");
// }

// function escapeRegex(text) {
//   return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// }

// async function getDirectSearchResults(keyword) {
//   const regex = new RegExp(escapeRegex(keyword), "i");
//   return await Product.find({
//     $or: [
//       { title: regex },
//       { description: regex },
//       { category: regex },
//       { brand: regex },
//     ],
//     totalStock: { $gt: 0 },
//   })
//     .sort({ wilsonScore: -1 })
//     .limit(20)
//     .lean();
// }

// async function handleAIEnhancedSearch(query) {
//   const products = await Product.find({ totalStock: { $gt: 0 } })
//     .limit(150)
//     .select(
//       "_id title description category brand price salePrice totalStock averageReview wilsonScore positiveReviews",
//     )
//     .lean();

//   const prompt = buildAIPrompt(query, products);

//   try {
//     const result = await model.generateContent(prompt);
//     const tokensUsed = result.usageMetadata?.totalTokens || "N/A";
//     console.log(`🧠 Gemini AI used with prompt tokens: ${tokensUsed}`);

//     const responseText = cleanJsonResponse(result.response.text());
//     const parsed = JSON.parse(responseText);
//     const ids = parsed.products.map((p) => p._id);

//     const aiResults = await Product.find({
//       _id: { $in: ids },
//       totalStock: { $gt: 0 },
//     })
//       .sort({ wilsonScore: -1 })
//       .lean();

//     return {
//       success: true,
//       message: parsed.message || "AI-enhanced results",
//       data: aiResults,
//       searchType: "ai_enhanced",
//     };
//   } catch (err) {
//     console.log("⚠️ AI failed. Falling back.");
//     return {
//       success: false,
//       message: "AI failed to understand your query",
//       data: [],
//       searchType: "fallback",
//     };
//   }
// }

// function buildAIPrompt(query, products) {
//   return `
// You are a smart eCommerce search assistant. Match the user query: "${query}" with the following products. Suggest products based on category, brand, title, description, price, and quality and current fashion trend.

// Return max 12 _id values in this JSON format:
// {
//   "query": "...",
//   "products": [
//     { "_id": "...", "title": "...", "salePrice": ..., "averageReview": ..., "wilsonScore": ... }
//   ],
//   "message": "Optional helpful note"
// }

// Product List:
// [
// ${products
//   .map((p) => {
//     return `{
//     "_id": "${p._id}",
//     "title": "${p.title}",
//     "category": "${p.category}",
//     "brand": "${p.brand}",
//     "price": ${p.price},
//     "salePrice": ${p.salePrice || p.price},
//     "averageReview": ${p.averageReview || 0},
//     "wilsonScore": ${p.wilsonScore || 0},
//     "positiveReviews": ${p.positiveReviews || 0},
//     "description": "${(p.description || "").slice(0, 60)}"
//   }`;
//   })
//   .join(",\n")}
// ]
//   `.trim();
// }

// function cleanJsonResponse(text) {
//   return text.replace(/```json|```/g, "").trim();
// }

// export default searchProducts;
