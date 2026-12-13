package com.anvilstrength.app;

import android.graphics.Bitmap;
import android.graphics.ColorSpace;
import android.graphics.ImageDecoder;
import android.os.Build;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;

/**
 * Pictures the web view can't read, such as the phone camera's HEIC, as a JPEG. Android reads those itself.
 * toJpeg({ data: base64 }) gives { data: base64 }, with the longest side at most 1600 pixels.
 */
@CapacitorPlugin(name = "PictureConverter")
public class PictureConverterPlugin extends Plugin {

    private static final int LONGEST_SIDE = 1600;

    @PluginMethod
    public void toJpeg(PluginCall call) {
        String data = call.getString("data");
        if (data == null) {
            call.reject("No picture");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) {
            call.reject("Needs Android 9");
            return;
        }
        try {
            ImageDecoder.Source source = ImageDecoder.createSource(ByteBuffer.wrap(Base64.decode(data, Base64.DEFAULT)));
            // Made smaller while reading, so a 200 megapixel photo doesn't fill the memory. Also turns it the right way up.
            Bitmap picture = ImageDecoder.decodeBitmap(source, (decoder, info, from) -> {
                int width = info.getSize().getWidth();
                int height = info.getSize().getHeight();
                double scale = Math.min(1.0, (double) LONGEST_SIDE / Math.max(width, height));
                decoder.setTargetSize(Math.max(1, (int) Math.round(width * scale)), Math.max(1, (int) Math.round(height * scale)));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
                decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB));
            });
            ByteArrayOutputStream jpeg = new ByteArrayOutputStream();
            picture.compress(Bitmap.CompressFormat.JPEG, 90, jpeg);
            picture.recycle();
            JSObject result = new JSObject();
            result.put("data", Base64.encodeToString(jpeg.toByteArray(), Base64.NO_WRAP));
            call.resolve(result);
        } catch (Exception | OutOfMemoryError e) {
            call.reject("Could not read the picture: " + e.getMessage());
        }
    }
}
