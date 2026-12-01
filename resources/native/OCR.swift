import Foundation
import Vision

do {
    let image = FileHandle.standardInput.readDataToEndOfFile()
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    try VNImageRequestHandler(data: image).perform([request])
    let text = (request.results ?? [])
        .compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: "\n")
    FileHandle.standardOutput.write(Data(text.utf8))
} catch {
    if CommandLine.arguments.contains("--diagnostic") {
        let failure = error as NSError
        FileHandle.standardError.write(Data("\(failure.domain) \(failure.code)\n".utf8))
    }
    exit(1)
}
