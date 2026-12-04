// PDFs do mapa para baixar (04/12/2026): vêm do Figma, não mais do site (ADR 0004, revisto). Ver o uso abaixo.
import Foundation
import Quartz
let args = CommandLine.arguments
if args.count < 7 {
  print("""
  PDFs de impressão a partir dos PDFs exportados do Figma (página "impressos", seção 348:739 do arquivo Marca — Interface).
  Cada página vira imagem JPEG em alta resolução, no tamanho real do papel (o Figma exporta 1 px = 1 pt e os efeitos
  deixam o PDF vetorial com 60+ MB).

  uso: npm run pdfs -- saida.pdf dpi qualidade larguraPt alturaPt entrada1.pdf [entrada2.pdf ...]
    A2: npm run pdfs -- public/arquivos/musa-mapa-da-visita-a2.pdf 300 0.85 1683.780 1190.551 a2.pdf
    A4: npm run pdfs -- public/arquivos/musa-mapa-da-visita-a4.pdf 300 0.85 595.276 841.890 a4-1.pdf a4-2.pdf a4-3.pdf a4-4.pdf a4-5.pdf
  """)
  exit(1)
}
// uso: rasterizar saida.pdf dpi qualidade larguraPt alturaPt entrada1.pdf [entrada2.pdf ...]
let saida = URL(fileURLWithPath: args[1])
let dpi = Double(args[2])!, qualidade = Double(args[3])!, PW = Double(args[4])!, PH = Double(args[5])!
var caixa = CGRect.zero
let ctxSaida = CGContext(saida as CFURL, mediaBox: &caixa, nil)!
var n = 0
for arq in args[6...] {
 guard let doc = CGPDFDocument(URL(fileURLWithPath: arq) as CFURL) else { fatalError(arq) }
 for i in 1...doc.numberOfPages {
  let p = doc.page(at: i)!; let r = p.getBoxRect(.mediaBox)
  let w = Int(PW * dpi / 72), h = Int(PH * dpi / 72)
  let k = min(Double(w) / r.width, Double(h) / r.height)
  let cs = CGColorSpace(name: CGColorSpace.sRGB)!
  let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
  ctx.interpolationQuality = .high; ctx.scaleBy(x: k, y: k); ctx.translateBy(x: -r.minX, y: -r.minY); ctx.drawPDFPage(p)
  let img = ctx.makeImage()!
  let dados = NSMutableData()
  let dest = CGImageDestinationCreateWithData(dados, "public.jpeg" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, img, [kCGImageDestinationLossyCompressionQuality: qualidade] as CFDictionary)
  CGImageDestinationFinalize(dest)
  let jpg = CGImage(jpegDataProviderSource: CGDataProvider(data: dados)!, decode: nil, shouldInterpolate: true, intent: .defaultIntent)!
  var mb = CGRect(x: 0, y: 0, width: PW, height: PH)
  ctxSaida.beginPage(mediaBox: &mb); ctxSaida.draw(jpg, in: mb); ctxSaida.endPage()
  n += 1; print("página \(n): \(w)x\(h) de \(arq)")
 }
}
ctxSaida.closePDF()
