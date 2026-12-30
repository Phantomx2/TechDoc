import hljs from "highlight.js/lib/core";
import type { LanguageFn } from "highlight.js";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import python from "highlight.js/lib/languages/python";
import glsl from "highlight.js/lib/languages/glsl";
import markdown from "highlight.js/lib/languages/markdown";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import typescript from "highlight.js/lib/languages/typescript";
import javascript from "highlight.js/lib/languages/javascript";
import sql from "highlight.js/lib/languages/sql";
import plaintext from "highlight.js/lib/languages/plaintext";

/** HLSL (DirectX shader language) grammar, built on highlight.js' C-like modes. */
const hlsl: LanguageFn = (h) => ({
  name: "HLSL",
  aliases: ["fx", "shader"],
  keywords: {
    keyword:
      "if else for while do switch case default break continue return discard clip struct cbuffer tbuffer class interface namespace typedef static const volatile uniform extern inline in out inout precise groupshared register packoffset technique pass compile shader",
    type:
      "void bool int uint dword half float double min16float min10float min16int min12int min16uint vector matrix string Texture1D Texture1DArray Texture2D Texture2DArray Texture2DMS Texture2DMSArray Texture3D TextureCube TextureCubeArray SamplerState SamplerComparisonState RWTexture1D RWTexture1DArray RWTexture2D RWTexture2DArray RWTexture3D RWBuffer RWStructuredBuffer StructuredBuffer AppendStructuredBuffer ConsumeStructuredBuffer ByteAddressBuffer RWByteAddressBuffer Buffer",
    literal: "true false NULL",
    built_in:
      "abs acos all any asin atan atan2 ceil clamp clip cos cosh cross ddx ddy degrees determinant distance dot exp exp2 faceforward floor fma fmod frac frexp isfinite isinf isnan ldexp length lerp lit log log10 log2 max min modf mul normalize pow radians reflect refract round rsqrt saturate sign sin sincos sinh smoothstep sqrt step tan tanh transpose trunc tex1D tex2D tex3D texCUBE tex2Dlod tex2Dgrad tex2Dproj Sample SampleLevel SampleGrad Load Store",
  },
  contains: [
    h.C_LINE_COMMENT_MODE,
    h.C_BLOCK_COMMENT_MODE,
    { scope: "meta", begin: /#\s*[a-z]+\b/, end: /$/ },
    // Vector/matrix types such as float4, float4x4, int3, half2, uint4...
    {
      scope: "type",
      match:
        /\b(?:float|int|uint|bool|half|double|min16float|min10float|min16int|min12int|min16uint|vector|matrix)(?:[1-4](?:x[1-4])?)?\b/,
    },
    h.C_NUMBER_MODE,
    h.QUOTE_STRING_MODE,
    { scope: "meta", begin: /\[[^\]]+\]/ },
  ],
});

/** VEX (Houdini) grammar: C-like syntax with @attribute and $global references. */
const vex: LanguageFn = (h) => ({
  name: "VEX",
  aliases: ["vfl", "houdini"],
  keywords: {
    keyword:
      "if else for foreach while do break continue return function export struct typedef const class new delete switch case default",
    type:
      "void int float vector vector2 vector4 vector2 matrix matrix2 matrix3 matrix4x4 string dict bsdf material sampler",
    literal: "true false NULL",
    built_in:
      "ch chf chi chv chs chramp chexprfit fit fit01 fit10 fit11 fit12 efit efit01 clamp lerp slerp smooth rotation rotate translate scale maketransform ident dihedral length distance distance2 normalize cross dot abs sin cos tan asin acos atan atan2 sinh cosh tanh pow exp log log10 sqrt rsqrt floor ceil round frac sign min max avg sum rand random noise curl curlnoise snoise onoise set setpointattrib getpointattrib setprimattrib getprimattrib setdetailattrib getdetailattrib setvertexattrib getvertexattrib addpoint addprim addvertex removepoint removeprim removevertex append interpolate sample point prim vertex detail opinput opinputpath npoints nprimitives nvertices printf sprintf concat strlen substring find split join re_find re_match re_replace degrees radians",
  },
  contains: [
    h.C_LINE_COMMENT_MODE,
    h.C_BLOCK_COMMENT_MODE,
    { scope: "meta", begin: /#\s*[a-z]+\b/, end: /$/ },
    h.QUOTE_STRING_MODE,
    h.APOS_STRING_MODE,
    h.C_NUMBER_MODE,
    { scope: "variable", begin: /@[A-Za-z_][A-Za-z0-9_]*/ },
    { scope: "variable", begin: /\$[A-Za-z_][A-Za-z0-9_]*/ },
  ],
});

let registered = false;

export function registerHighlightLanguages(): void {
  if (registered) return;
  hljs.registerLanguage("cpp", cpp);
  hljs.registerLanguage("csharp", csharp);
  hljs.registerLanguage("hlsl", hlsl);
  hljs.registerLanguage("python", python);
  hljs.registerLanguage("vex", vex);
  hljs.registerLanguage("glsl", glsl);
  hljs.registerLanguage("markdown", markdown);
  hljs.registerLanguage("bash", bash);
  hljs.registerLanguage("json", json);
  hljs.registerLanguage("typescript", typescript);
  hljs.registerLanguage("javascript", javascript);
  hljs.registerLanguage("sql", sql);
  hljs.registerLanguage("plaintext", plaintext);
  registered = true;
}

registerHighlightLanguages();

export default hljs;
