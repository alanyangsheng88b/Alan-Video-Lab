// Uses the locally installed Apple Vision framework; no network or models shipped.
import Foundation
import CoreGraphics
import CoreVideo
import ImageIO
import Vision
import CoreImage
import UniformTypeIdentifiers
enum MaskProblem: Error {case badArguments, unreadable, noSubject, weakMask, writeFailed}
let maximumSide=1280
func alphaCoverage(_ image:CGImage) -> Double? {
 let w=image.width,h=image.height
 guard w>0,h>0,w<=maximumSide,h<=maximumSide else {return nil}
 let colorSpace=CGColorSpace(name:CGColorSpace.sRGB)!
 var pixels=[UInt8](repeating:0,count:w*h*4)
 return pixels.withUnsafeMutableBytes { storage in
  guard let ctx=CGContext(data:storage.baseAddress,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:colorSpace,
     bitmapInfo:CGImageAlphaInfo.premultipliedLast.rawValue|CGBitmapInfo.byteOrder32Big.rawValue) else {return nil}
  ctx.draw(image,in:CGRect(x:0,y:0,width:CGFloat(w),height:CGFloat(h)))
  var solid=0
  for i in stride(from:3,to:storage.count,by:4){if storage[i]>=128{solid+=1}}
  return Double(solid)/Double(w*h)
 }
}
func run() throws {
 guard CommandLine.arguments.count==3 else{throw MaskProblem.badArguments}
 let src=URL(fileURLWithPath:CommandLine.arguments[1]),dest=URL(fileURLWithPath:CommandLine.arguments[2])
 guard src != dest,let reader=CGImageSourceCreateWithURL(src as CFURL,nil),CGImageSourceGetCount(reader)==1,
       let thumb=CGImageSourceCreateThumbnailAtIndex(reader,0,[
       kCGImageSourceCreateThumbnailFromImageAlways:true,kCGImageSourceCreateThumbnailWithTransform:true,kCGImageSourceThumbnailMaxPixelSize:maximumSide
       ] as CFDictionary) else {throw MaskProblem.unreadable}
 let result:CGImage,mode:String
 if let cov=alphaCoverage(thumb),cov>=0.025,cov<=0.97 {result=thumb;mode="input-alpha"}
 else {
  guard #available(macOS 14, *) else{throw MaskProblem.noSubject}
  let req=VNGenerateForegroundInstanceMaskRequest(),handler=VNImageRequestHandler(cgImage:thumb,options:[:])
  try handler.perform([req])
  guard let obs=req.results?.first,!obs.allInstances.isEmpty else{throw MaskProblem.noSubject}
  // Choose the largest foreground in the native instance labels; no hidden person/identity inference.
  let label=obs.instanceMask
  guard CVPixelBufferGetPixelFormatType(label)==kCVPixelFormatType_OneComponent8 else{throw MaskProblem.weakMask}
  CVPixelBufferLockBaseAddress(label,.readOnly)
  var counts=[UInt64](repeating:0,count:256)
  if let raw=CVPixelBufferGetBaseAddress(label)?.assumingMemoryBound(to:UInt8.self) {
   let w=CVPixelBufferGetWidth(label),h=CVPixelBufferGetHeight(label),stride=CVPixelBufferGetBytesPerRow(label)
   for row in 0..<h {for col in 0..<w {counts[Int(raw[row*stride+col])]+=1}}
  }
  CVPixelBufferUnlockBaseAddress(label,.readOnly)
  guard let largest=obs.allInstances.filter({$0>0&&$0<256}).max(by:{counts[$0]<counts[$1]}),counts[largest]>0 else{throw MaskProblem.noSubject}
  let rgba=try obs.generateMaskedImage(ofInstances:IndexSet(integer:largest),from:handler,croppedToInstancesExtent:false)
  let cimage=CIImage(cvPixelBuffer:rgba)
  guard let merged=CIContext(options:[.useSoftwareRenderer:true]).createCGImage(cimage,from:cimage.extent),
        let cov=alphaCoverage(merged),cov>=0.025,cov<=0.97 else{throw MaskProblem.weakMask}
  result=merged;mode="vision-largest-foreground"
 }
 guard let writer=CGImageDestinationCreateWithURL(dest as CFURL,UTType.png.identifier as CFString,1,nil) else{throw MaskProblem.writeFailed}
 CGImageDestinationAddImage(writer,result,nil)
 guard CGImageDestinationFinalize(writer) else{throw MaskProblem.writeFailed}
 print("{\"mask\":\"\(mode)\",\"width\":\(result.width),\"height\":\(result.height)}")
}
do {try run()} catch {
 FileHandle.standardError.write(Data("Foreground segmentation did not produce a usable mask.\n".utf8));exit(1)
}
