package cn.tjcanvas.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.chinese.ChineseTextRecognizerOptions;

/**
 * 图片文字识别（ML Kit 中文离线模型）。
 *
 * 用途：同学把教务系统 / 成绩单的截图丢进来，直接解析成课程 + 学分 + 成绩，
 * 不用一门一门手敲。
 *
 * 模型随 APK 打包（text-recognition-chinese 是 bundled 版本），不依赖 Google Play 服务，
 * 国内设备也能用，识别过程完全在本地，不上传图片。
 */
@CapacitorPlugin(name = "TjOcr")
public class OcrPlugin extends Plugin {

    private TextRecognizer recognizer() {
        return TextRecognition.getClient(new ChineseTextRecognizerOptions.Builder().build());
    }

    @PluginMethod
    public void recognize(PluginCall call) {
        String b64 = call.getString("base64", "");
        if (b64 == null || b64.isEmpty()) {
            call.reject("没有拿到图片数据");
            return;
        }
        // 允许带 data:image/jpeg;base64, 前缀
        int comma = b64.indexOf(',');
        if (b64.startsWith("data:") && comma > 0) b64 = b64.substring(comma + 1);

        Bitmap bmp;
        try {
            byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
            bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Exception e) {
            call.reject("图片解析失败：" + e.getMessage());
            return;
        }
        if (bmp == null) {
            call.reject("图片格式不支持");
            return;
        }

        final Bitmap image = bmp;
        InputImage input = InputImage.fromBitmap(image, 0);
        recognizer().process(input)
                .addOnSuccessListener(result -> {
                    StringBuilder sb = new StringBuilder();
                    for (Text.TextBlock block : result.getTextBlocks()) {
                        for (Text.Line line : block.getLines()) {
                            sb.append(line.getText()).append('\n');
                        }
                    }
                    JSObject ret = new JSObject();
                    ret.put("text", sb.toString());
                    ret.put("blocks", result.getTextBlocks().size());
                    image.recycle();
                    call.resolve(ret);
                })
                .addOnFailureListener(e -> {
                    image.recycle();
                    call.reject("识别失败：" + e.getMessage());
                });
    }
}
