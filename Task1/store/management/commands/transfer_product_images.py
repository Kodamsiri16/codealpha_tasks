from pathlib import Path

from django.core.management.base import BaseCommand
from cloudinary.uploader import upload

from store.models import Product


class Command(BaseCommand):
    help = "Transfer existing product images to Cloudinary"

    def add_arguments(self, parser):
        parser.add_argument(
            "--apply",
            action="store_true",
            help="Upload images and update database records",
        )

    def handle(self, *args, **options):
        media_root = Path(
            r"C:\Users\hp\Documents\ReLoop\media"
        )

        products = Product.objects.exclude(image="")

        for product in products:
            image_name = str(product.image)

            if not image_name.startswith("products/"):
                self.stdout.write(
                    f"SKIPPED: Product {product.id} - {image_name}"
                )
                continue

            image_path = media_root / image_name

            if not image_path.is_file():
                self.stdout.write(
                    f"MISSING: Product {product.id} - {image_name}"
                )
                continue

            self.stdout.write(
                f"FOUND: Product {product.id} - {image_name}"
            )

            if options["apply"]:
                result = upload(
                    str(image_path),
                    public_id=Path(image_name).stem,
                    folder="products",
                    overwrite=True,
                    unique_filename=False,
                    resource_type="image",
                )

                product.image = result["public_id"]
                product.save(update_fields=["image"])

                self.stdout.write(
                    self.style.SUCCESS(
                        f"UPLOADED: Product {product.id}"
                    )
                )

        if not options["apply"]:
            self.stdout.write(
                self.style.WARNING(
                    "DRY RUN ONLY. No uploads or database changes made."
                )
            )