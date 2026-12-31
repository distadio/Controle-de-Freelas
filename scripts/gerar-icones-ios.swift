// Gera o ícone de 1024 px e o olho da tela de abertura do iPhone.
// Uso: swift scripts/gerar-icones-ios.swift
//
// A arte é a mesma de public/icons/icon-512.png. O olho vem de loja/icone/olho.png (434 px, o maior
// original que temos, tirado do logo vertical da Pulo do Gato); o fundo e o brilho são desenhados
// aqui já em 1024 px. Com um original maior ou vetorial, troque o olho.png e rode de novo.
import AppKit

let raiz = FileManager.default.currentDirectoryPath
func ler(_ caminho: String) -> CGImage {
    let dados = NSData(contentsOfFile: "\(raiz)/\(caminho)")!
    return CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithData(dados, nil)!, 0, nil)!
}
func gravar(_ imagem: CGImage, _ caminho: String) {
    let destino = CGImageDestinationCreateWithURL(URL(fileURLWithPath: "\(raiz)/\(caminho)") as CFURL, "public.png" as CFString, 1, nil)!
    CGImageDestinationAddImage(destino, imagem, nil)
    precondition(CGImageDestinationFinalize(destino))
}
let sRGB = CGColorSpace(name: CGColorSpace.sRGB)!
func tela(_ lado: Int, opaca: Bool) -> CGContext {
    let alfa = opaca ? CGImageAlphaInfo.noneSkipLast : CGImageAlphaInfo.premultipliedLast
    let c = CGContext(data: nil, width: lado, height: lado, bitsPerComponent: 8, bytesPerRow: 0, space: sRGB, bitmapInfo: alfa.rawValue)!
    c.interpolationQuality = .high
    return c
}
func cor(_ r: Int, _ g: Int, _ b: Int, _ a: Double = 1) -> CGColor {
    CGColor(colorSpace: sRGB, components: [CGFloat(r) / 255, CGFloat(g) / 255, CGFloat(b) / 255, CGFloat(a)])!
}

let olho = ler("loja/icone/olho.png")

// Ícone: fundo #0d0d0d, brilho dourado e o olho com 632 px (a mesma proporção do ícone de 512)
let lado = 1024
let c = tela(lado, opaca: true)
c.setFillColor(cor(13, 13, 13))
c.fill(CGRect(x: 0, y: 0, width: lado, height: lado))
let centro = CGPoint(x: 512, y: 512), raio = 316.0
let brilho = CGGradient(colorsSpace: sRGB, colors: [cor(255, 191, 5, 0.42), cor(255, 191, 5, 0.42), cor(255, 191, 5, 0.17), cor(255, 191, 5, 0.05), cor(255, 191, 5, 0)] as CFArray, locations: [0, 0.64, 0.76, 0.88, 1])!
c.drawRadialGradient(brilho, startCenter: centro, startRadius: 0, endCenter: centro, endRadius: raio * 1.56, options: [])
c.draw(olho, in: CGRect(x: centro.x - raio, y: centro.y - raio, width: raio * 2, height: raio * 2))
gravar(c.makeImage()!, "ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png")

// Tela de abertura do sistema: só o olho, 128 pt, sobre o fundo preto da LaunchScreen
for escala in 1...3 {
    let l = 128 * escala
    let t = tela(l, opaca: false)
    t.draw(olho, in: CGRect(x: 0, y: 0, width: l, height: l))
    gravar(t.makeImage()!, "ios/App/App/Assets.xcassets/Olho.imageset/olho@\(escala)x.png")
}
