# vendor

웹앱의 AI 학습 화면(js/ai-core.js)이 쓰는 파일입니다. 기관 인터넷에서 다른 사이트가 막혀 있어도 되도록 저장소에 함께 둡니다.

- `tf/`: TensorFlow.js 4.22.0과 WASM 백엔드 (npm `@tensorflow/tfjs`, `@tensorflow/tfjs-backend-wasm`, Apache-2.0)
- `mobilenet/`: ImageNet으로 미리 학습된 MobileNetV2 0.35 (224×224, 마지막 분류층 없음). Teachable Machine 이미지 모델이 쓰는 것과 같은 파일
  (`storage.googleapis.com/teachable-machine-models/mobilenet_v2_weights_tf_dim_ordering_tf_kernels_0.35_224_no_top`)
